/**
 * Streams an uncompressed ZIP straight out of R2. File sizes and checksums are already in D1,
 * so the Worker only writes small headers and never has to read the photos itself.
 */
export type ZipEntry = { key: string; name: string; size: number; crc: number };

const te = new TextEncoder();
const MAX_FILES = 250;
const MAX_BYTES = 1_000_000_000;

/** Splits a gallery into ZIPs that a phone and one Worker request can both handle. */
export function splitParts<T extends { size_full: number }>(photos: T[]): T[][] {
  const parts: T[][] = [];
  let bytes = 0;
  for (const p of photos) {
    const last = parts[parts.length - 1];
    if (!last || last.length >= MAX_FILES || bytes + p.size_full > MAX_BYTES) {
      parts.push([p]);
      bytes = p.size_full;
    } else {
      last.push(p);
      bytes += p.size_full;
    }
  }
  return parts;
}

export function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>();
  return names.map((n) => {
    const dot = n.lastIndexOf('.');
    const stem = dot > 0 ? n.slice(0, dot) : n;
    const ext = dot > 0 ? n.slice(dot) : '';
    let out = n;
    for (let i = 2; seen.has(out.toLowerCase()); i++) out = `${stem}-${i}${ext}`;
    seen.add(out.toLowerCase());
    return out;
  });
}

function header(central: boolean, e: ZipEntry, name: Uint8Array, time: number, date: number, offset: number) {
  const buf = new Uint8Array((central ? 46 : 30) + name.length);
  const v = new DataView(buf.buffer);
  let o = 0;
  const u16 = (n: number) => (v.setUint16(o, n, true), (o += 2));
  const u32 = (n: number) => (v.setUint32(o, n >>> 0, true), (o += 4));
  u32(central ? 0x02014b50 : 0x04034b50);
  if (central) u16(20);
  u16(20);
  u16(0x0800); // names are UTF-8
  u16(0); // stored, photos do not compress further
  u16(time);
  u16(date);
  u32(e.crc);
  u32(e.size);
  u32(e.size);
  u16(name.length);
  u16(0);
  if (central) {
    u16(0);
    u16(0);
    u16(0);
    u32(0);
    u32(offset);
  }
  buf.set(name, o);
  return buf;
}

export function zipStream(entries: ZipEntry[], open: (key: string) => Promise<ReadableStream | null>) {
  const names = entries.map((e) => te.encode(e.name));
  const total = entries.reduce((n, e, i) => n + 76 + names[i].length * 2 + e.size, 22);
  const d = new Date(Date.now() + 3 * 3600_000);
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5);
  const date = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();

  const { readable, writable } = new FixedLengthStream(total);
  const write = async (chunk: Uint8Array) => {
    const w = writable.getWriter();
    await w.write(chunk);
    w.releaseLock();
  };
  const run = async () => {
    try {
      const central: Uint8Array[] = [];
      let offset = 0;
      for (const [i, e] of entries.entries()) {
        const file = await open(e.key);
        if (!file) throw new Error(`missing ${e.key}`);
        const local = header(false, e, names[i], time, date, 0);
        central.push(header(true, e, names[i], time, date, offset));
        await write(local);
        await file.pipeTo(writable, { preventClose: true });
        offset += local.length + e.size;
      }
      let size = 0;
      for (const c of central) {
        await write(c);
        size += c.length;
      }
      const end = new Uint8Array(22);
      const v = new DataView(end.buffer);
      v.setUint32(0, 0x06054b50, true);
      v.setUint16(8, entries.length, true);
      v.setUint16(10, entries.length, true);
      v.setUint32(12, size, true);
      v.setUint32(16, offset, true);
      await write(end);
      await writable.close();
    } catch (err) {
      console.error('zip failed', err);
      await writable.abort(err).catch(() => {});
    }
  };
  return { readable, total, run };
}
