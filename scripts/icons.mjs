/** Draws the app icons. Run `node scripts/icons.mjs` after changing them; the results are kept in public/icons. */
import sharp from 'sharp';

// The tiles of the favicon, inside the circle that Android may cut out of an icon.
const draw = (ground, a, b, c) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 62 62"><path fill="${ground}" d="M-15-15h62v62h-62z"/><path fill="${a}" d="M0 0h19v19H0z"/><path fill="${b}" d="M21 0h11v19H21zM0 21h11v11H0z"/><path fill="${c}" d="M13 21h19v11H13z"/></svg>`;
const icons = {
  gallery: draw('#f4f0eb', '#d3b797', '#6f4a33', '#2b211b'),
  admin: draw('#1a1410', '#e2d2bf', '#a4704f', '#ffffff'),
};
for (const [name, svg] of Object.entries(icons))
  for (const size of [180, 192, 512]) await sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png({ palette: true }).toFile(`public/icons/${name}-${size}.png`);
