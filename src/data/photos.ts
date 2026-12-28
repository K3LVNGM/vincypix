/**
 * PORTFOLIO PHOTOS
 * These are sample images from free MotionSites resources, so they have no `place`
 * and the site labels them as sample photos.
 * For a real photo: drop the file in src/assets/photos, add it below and give it a `place`,
 * e.g. place: l('Serengeti', 'Serengeti'). The "sample" label then disappears for that photo.
 */
import type { ImageMetadata } from 'astro';
import type { L } from './packages';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/photos/*.{jpg,jpeg,png,webp}', { eager: true });
export const img = (name: string): ImageMetadata => {
  const hit = files[`../assets/photos/${name}`];
  if (!hit) throw new Error(`Missing photo: ${name}`);
  return hit.default;
};

export type Category = 'weddings' | 'safari' | 'corporate' | 'events' | 'studio';
export type Photo = { file: string; cat: Category; title: L; place?: L; tall?: boolean };

const l = (en: string, sw: string): L => ({ en, sw });

export const photos: Photo[] = [
  { file: 'elephant-hero.jpg', cat: 'safari', title: l('Golden Hour Giant', 'Jitu la Machweo') },
  { file: 'gown-ivory.webp', cat: 'weddings', title: l('The Ivory Gown', 'Gauni Jeupe'), tall: true },
  { file: 'lion-gaze.webp', cat: 'safari', title: l('Something Understood', 'Tumeelewana') },
  { file: 'corp-back.webp', cat: 'corporate', title: l('Brand Portrait', 'Picha ya Chapa'), tall: true },
  { file: 'night-shared.webp', cat: 'events', title: l('Shared Sky', 'Anga Moja'), tall: true },
  { file: 'herd.webp', cat: 'safari', title: l('The Long Walk Home', 'Safari ya Kurudi Nyumbani') },
  { file: 'gown-sage.webp', cat: 'weddings', title: l('Sage Bridesmaid', 'Msindikizaji wa Bibi Harusi'), tall: true },
  { file: 'dust.webp', cat: 'safari', title: l('Before the Dust Settled', 'Kabla Vumbi Halijatulia') },
  { file: 'night-umbrella.webp', cat: 'studio', title: l('Clear Rain', 'Mvua Angavu'), tall: true },
  { file: 'census.webp', cat: 'safari', title: l('Census', 'Sensa') },
  { file: 'corp-profile.webp', cat: 'corporate', title: l('Executive Profile', 'Picha ya Kiongozi'), tall: true },
  { file: 'gown-champagne.webp', cat: 'weddings', title: l('Champagne Send-off', 'Send-off ya Shampeni'), tall: true },
  { file: 'listening.webp', cat: 'safari', title: l('Listening Posture', 'Kusikiliza') },
  { file: 'night-cafe.webp', cat: 'events', title: l('Warm Doors', 'Milango ya Joto'), tall: true },
  { file: 'elephant-portrait.jpg', cat: 'safari', title: l('Ivory & Green', 'Pembe na Kijani'), tall: true },
  { file: 'night-lamp.webp', cat: 'studio', title: l('Lamp Light', 'Mwanga wa Taa'), tall: true },
  { file: 'corp-cap.webp', cat: 'corporate', title: l('Creator Campaign', 'Kampeni ya Mtayarishaji') },
  { file: 'night-river.webp', cat: 'events', title: l('River Rail', 'Kingo za Mto'), tall: true },
  { file: 'night-scarf.webp', cat: 'studio', title: l('Lilac Knot', 'Fundo la Zambarau'), tall: true },
  { file: 'night-plum.webp', cat: 'events', title: l('Wool Night', 'Usiku wa Sufu'), tall: true },
  { file: 'corp-motion.webp', cat: 'corporate', title: l('Motion Study', 'Mwendo') },
  { file: 'night-taxi.webp', cat: 'events', title: l('Back Seats', 'Viti vya Nyuma'), tall: true },
];

export const byCat = (c: Category) => photos.filter((p) => p.cat === c);

/**
 * PHOTOS OF VINCY
 * portrait and atWork show nothing until a file name is filled in here.
 *   cutout:   Vincy with the background removed (.png or .webp, trimmed to him, 1600 px or more
 *             tall). Turns on the big name opening of the home page.
 *   cutoutIsSample: true while the cut-out is a made-up stand-in. Shows "Sample photo, not Vincy".
 *             Set it to false together with his real photo.
 *   portrait: a full photo of Vincy, for the About page and the About panel on the home page
 *   atWork:   Vincy on safari, with a couple, in the studio or editing (home page)
 */
export const vincy: { cutout: string; cutoutIsSample: boolean; portrait: string; atWork: string[] } = { cutout: 'sample-photographer.webp', cutoutIsSample: true, portrait: '', atWork: [] };
