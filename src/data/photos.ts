/**
 * PORTFOLIO PHOTOS
 * Placeholder images come from free MotionSites resources.
 * TODO(Vincy): replace with your own photos (drop files in src/assets/photos and update this list).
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
export type Photo = { file: string; cat: Category; title: L; place: L; tall?: boolean };

const l = (en: string, sw: string): L => ({ en, sw });

export const photos: Photo[] = [
  { file: 'elephant-hero.jpg', cat: 'safari', title: l('Golden Hour Giant', 'Jitu la Machweo'), place: l('Serengeti, Tanzania', 'Serengeti, Tanzania') },
  { file: 'gown-ivory.webp', cat: 'weddings', title: l('The Ivory Gown', 'Gauni Jeupe'), place: l('Arusha', 'Arusha'), tall: true },
  { file: 'lion-gaze.webp', cat: 'safari', title: l('Something Understood', 'Tumeelewana'), place: l('Ngorongoro Crater', 'Kreta ya Ngorongoro') },
  { file: 'corp-back.webp', cat: 'corporate', title: l('Brand Portrait', 'Picha ya Chapa'), place: l('Studio, Arusha', 'Studio, Arusha'), tall: true },
  { file: 'night-shared.webp', cat: 'events', title: l('Shared Sky', 'Anga Moja'), place: l('Engagement night', 'Usiku wa uchumba'), tall: true },
  { file: 'herd.webp', cat: 'safari', title: l('The Long Walk Home', 'Safari ya Kurudi Nyumbani'), place: l('Tarangire', 'Tarangire') },
  { file: 'gown-sage.webp', cat: 'weddings', title: l('Sage Bridesmaid', 'Msindikizaji wa Bibi Harusi'), place: l('Mount Meru Hotel', 'Hoteli ya Mount Meru'), tall: true },
  { file: 'dust.webp', cat: 'safari', title: l('Before the Dust Settled', 'Kabla Vumbi Halijatulia'), place: l('Serengeti', 'Serengeti') },
  { file: 'night-umbrella.webp', cat: 'studio', title: l('Clear Rain', 'Mvua Angavu'), place: l('Studio set', 'Studio'), tall: true },
  { file: 'census.webp', cat: 'safari', title: l('Census', 'Sensa'), place: l('Ngorongoro', 'Ngorongoro') },
  { file: 'corp-profile.webp', cat: 'corporate', title: l('Executive Profile', 'Picha ya Kiongozi'), place: l('Head office', 'Ofisi kuu'), tall: true },
  { file: 'gown-champagne.webp', cat: 'weddings', title: l('Champagne Send-off', 'Send-off ya Shampeni'), place: l('Arusha', 'Arusha'), tall: true },
  { file: 'listening.webp', cat: 'safari', title: l('Listening Posture', 'Kusikiliza'), place: l('Serengeti', 'Serengeti') },
  { file: 'night-cafe.webp', cat: 'events', title: l('Warm Doors', 'Milango ya Joto'), place: l('Private dinner', 'Chakula binafsi'), tall: true },
  { file: 'elephant-portrait.jpg', cat: 'safari', title: l('Ivory & Green', 'Pembe na Kijani'), place: l('Arusha National Park', 'Hifadhi ya Taifa Arusha'), tall: true },
  { file: 'night-lamp.webp', cat: 'studio', title: l('Lamp Light', 'Mwanga wa Taa'), place: l('Studio set', 'Studio'), tall: true },
  { file: 'corp-cap.webp', cat: 'corporate', title: l('Creator Campaign', 'Kampeni ya Mtayarishaji'), place: l('Arusha', 'Arusha') },
  { file: 'night-river.webp', cat: 'events', title: l('River Rail', 'Kingo za Mto'), place: l('Proposal shoot', 'Picha za posa'), tall: true },
  { file: 'elephant-calf-sunset.jpg', cat: 'safari', title: l('Mother & Calf', 'Mama na Ndama'), place: l('Serengeti', 'Serengeti') },
  { file: 'night-scarf.webp', cat: 'studio', title: l('Lilac Knot', 'Fundo la Zambarau'), place: l('Studio set', 'Studio'), tall: true },
  { file: 'night-plum.webp', cat: 'events', title: l('Wool Night', 'Usiku wa Sufu'), place: l('Birthday portraits', 'Picha za kuzaliwa'), tall: true },
  { file: 'corp-motion.webp', cat: 'corporate', title: l('Motion Study', 'Mwendo'), place: l('Product launch', 'Uzinduzi wa bidhaa') },
  { file: 'night-taxi.webp', cat: 'events', title: l('Back Seats', 'Viti vya Nyuma'), place: l('Wedding after-party', 'Pati baada ya harusi'), tall: true },
  { file: 'elephant-acacia.jpg', cat: 'safari', title: l('Under the Acacias', 'Chini ya Mikakaya'), place: l('Tarangire', 'Tarangire') },
];

export const byCat = (c: Category) => photos.filter((p) => p.cat === c);
