/** Splits photos into ZIPs that a phone and one Worker request can both handle. Used by the page and the Worker. */
const MAX_FILES = 250;
const MAX_BYTES = 1_000_000_000;

export function splitParts<T extends { size: number }>(photos: T[]): T[][] {
  const parts: T[][] = [];
  let bytes = 0;
  for (const p of photos) {
    const last = parts[parts.length - 1];
    if (!last || last.length >= MAX_FILES || bytes + p.size > MAX_BYTES) {
      parts.push([p]);
      bytes = p.size;
    } else {
      last.push(p);
      bytes += p.size;
    }
  }
  return parts;
}
