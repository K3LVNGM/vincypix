/**
 * The backdrop colour of a photo, read from its left edge at build time.
 * Page openings use it, so the photograph sets the colour of the page and not the other way round.
 * A dark edge with a purple cast becomes the site's dark brown, because purple is not one of its colours.
 */
import path from 'node:path';
import sharp from 'sharp';

export async function tone(file: string) {
  const src = sharp(path.join(process.cwd(), 'src/assets/photos', file));
  const { width = 1, height = 1 } = await src.metadata();
  const strip = await src.extract({ left: 0, top: 0, width: Math.max(1, Math.round(width * 0.03)), height }).toBuffer();
  const { data } = await sharp(strip).removeAlpha().toColourspace('srgb').resize(1, 1).raw().toBuffer({ resolveWithObject: true });
  const rgb = [data[0], data[1], data[2]];
  const [r, g, b] = rgb.map((v) => ((v / 255) <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const dark = light < 0.2;
  const purple = data[1] < data[0] && data[1] < data[2];
  return { bg: dark && purple ? 'var(--ink)' : `rgb(${rgb.join(' ')})`, dark };
}
