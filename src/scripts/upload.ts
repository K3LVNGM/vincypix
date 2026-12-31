/** Prepares each photo in the browser (three sizes plus a checksum) and sends it to storage. */
import { api, ApiError } from './dom';

const table = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
export async function crc32(blob: Blob) {
  let c = 0xffffffff;
  for (let at = 0; at < blob.size; at += 4_194_304) {
    const part = new Uint8Array(await blob.slice(at, at + 4_194_304).arrayBuffer());
    for (let i = 0; i < part.length; i++) c = table[(c ^ part[i]) & 255] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function scaled(src: ImageBitmap | HTMLCanvasElement, longEdge: number) {
  const s = Math.min(1, longEdge / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(src.width * s));
  c.height = Math.max(1, Math.round(src.height * s));
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; // transparent PNGs become white, not black
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const jpeg = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('unreadable'))), 'image/jpeg', q));

const HIGH = 3600;
export const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];
export const targetName = (file: File, mode: 'high' | 'original') =>
  mode === 'high' && file.type !== 'image/jpeg' ? file.name.replace(/\.[^.]*$/, '') + '.jpg' : file.name;

async function prepare(file: File, mode: 'high' | 'original') {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('unreadable');
  }
  const { width, height } = bmp;
  const big = scaled(bmp, HIGH);
  bmp.close();
  const mid = scaled(big, 2048);
  const web = await jpeg(mid, 0.85);
  const thumb = await jpeg(scaled(mid, 720), 0.8);
  // Small JPEGs are kept as they are: saving them again would only lose quality.
  const keep = mode === 'original' || (file.type === 'image/jpeg' && Math.max(width, height) <= HIGH);
  const full: Blob = keep ? file : await jpeg(big, 0.92);
  big.width = mid.width = 0; // frees memory early on phones
  return { width, height, thumb, web, full, crc32: await crc32(full), mime: keep ? file.type : 'image/jpeg' };
}

async function put(url: string, blob: Blob) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { method: 'PUT', body: blob, credentials: 'same-origin' });
      if (res.ok) return;
      throw new ApiError(res.status, (await res.json().catch(() => ({}))).error || 'server', {});
    } catch (err) {
      const fatal = err instanceof ApiError && err.status < 500;
      if (fatal || attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
}

export async function uploadPhoto(galleryId: string, file: File, mode: 'high' | 'original', album = '') {
  const p = await prepare(file, mode);
  const { id } = await api<{ id: string }>(`/api/admin/galleries/${galleryId}/photos`, 'POST', {
    filename: targetName(file, mode),
    mime: p.mime,
    width: p.width,
    height: p.height,
    thumb: p.thumb.size,
    web: p.web.size,
    full: p.full.size,
    crc32: p.crc32,
    album,
  });
  try {
    for (const v of ['thumb', 'web', 'full'] as const) await put(`/api/admin/photos/${id}/${v}`, p[v]);
    await api(`/api/admin/photos/${id}/ready`, 'POST', {});
    return id;
  } catch (err) {
    api(`/api/admin/photos/${id}`, 'DELETE').catch(() => {}); // give the space back
    throw err;
  }
}

/* ---------- photos for the public site ---------- */
const SITE_WIDTHS = [480, 1000, 2000];
const blobOf = (c: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('unreadable'))), type, q));

function hasHoles(src: HTMLCanvasElement) {
  const { data } = src.getContext('2d')!.getImageData(0, 0, src.width, src.height);
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 20) clear++;
  return clear > data.length / 4 / 50; // more than 2% see-through
}

/** Makes the web sizes and sends them. Drawing the photo again also leaves out its GPS position. */
export async function uploadSitePhoto(file: File): Promise<{ id: string; w: number; h: number; src: [number, string][]; cutout: boolean }> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('unreadable');
  }
  const { width, height } = bmp;
  const draw = (w: number, paper: boolean) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = Math.max(1, Math.round((height / width) * w));
    const g = c.getContext('2d', { willReadFrequently: w <= 480 })!;
    if (paper) {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
    }
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  };
  const cutout = file.type !== 'image/jpeg' && hasHoles(draw(Math.min(width, 200), false));
  const top = Math.min(width, SITE_WIDTHS[SITE_WIDTHS.length - 1]);
  let widths = [...SITE_WIDTHS.filter((w) => w < top), top];
  // Safari cannot save WebP. It gets JPEG, or PNG for a cut-out, which is heavy, so that stops at 1000 pixels.
  const webp = (await blobOf(draw(10, true), 'image/webp', 0.8)).type === 'image/webp';
  const type = webp ? 'image/webp' : cutout ? 'image/png' : 'image/jpeg';
  if (type === 'image/png' && widths.length > 1) widths = widths.filter((w) => w <= 1000);
  const blobs: [number, Blob][] = [];
  for (const w of widths) {
    const c = draw(w, !cutout);
    blobs.push([w, await blobOf(c, type, 0.82)]);
    c.width = 0; // frees memory early on phones
  }
  bmp.close();
  const { id } = await api<{ id: string }>('/api/admin/site-photos', 'POST', { width, height, mime: type, sizes: blobs.map(([w, b]) => [w, b.size]) });
  for (const [w, b] of blobs) await put(`/api/admin/site-photos/${id}/${w}`, b);
  const { sizes } = await api<{ sizes: [number, string][] }>(`/api/admin/site-photos/${id}/ready`, 'POST', {});
  return { id, w: width, h: height, src: sizes, cutout };
}
