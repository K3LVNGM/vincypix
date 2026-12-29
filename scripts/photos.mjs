/**
 * Makes the web sizes of the photos in src/assets/photos, before every build.
 * Writes public/photos/<name>-<hash>-<width>.webp and the list src/data/photo-files.json.
 * Photos that Vincy uploads in /admin do not pass here: the browser makes their sizes.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const from = 'src/assets/photos/';
const to = 'public/photos/';
const WIDTHS = [480, 1000, 2000];

await mkdir(to, { recursive: true });
const old = new Set(await readdir(to));
const list = {};
for (const file of (await readdir(from)).sort()) {
  const data = await readFile(from + file);
  const { width, height } = await sharp(data).metadata();
  const name = `${file.replace(/\.\w+$/, '')}-${createHash('sha256').update(data).digest('hex').slice(0, 8)}`;
  // Every step below the photo's own width, then the photo itself.
  const widths = [...WIDTHS.filter((w) => w < width), Math.min(width, WIDTHS.at(-1))].filter((w, i, all) => all.indexOf(w) === i);
  for (const w of widths) {
    const out = `${name}-${w}.webp`;
    if (!old.delete(out)) await sharp(data).resize({ width: w }).webp({ quality: 82 }).toFile(to + out);
  }
  list[file] = { w: width, h: height, src: widths.map((w) => [w, `/photos/${name}-${w}.webp`]) };
}
await Promise.all([...old].map((f) => rm(to + f)));
await writeFile('src/data/photo-files.json', JSON.stringify(list, null, 1) + '\n');
