/**
 * STARTING PHOTOS
 * The site shows these until photos are saved in /admin > Photos. From then on it shows the saved list.
 * The files are sample images from free MotionSites resources, so each one is marked and labelled as a sample.
 * Files live in src/assets/photos; `npm run photos` makes their web sizes.
 */
import files from './photo-files.json';
import type { L, ServiceKey } from './packages';

/** 'vincy' = photos of Vincy himself. They never show in the portfolio. */
export type Category = ServiceKey | 'vincy';
/** Web sizes of one photo: [width, address], smallest first. */
export type Sizes = [number, string][];
export type SitePhoto = {
  id: string; // file name for a starting photo, otherwise the id of an upload
  cat: Category;
  title: L;
  place?: L;
  sample?: boolean;
  hidden?: boolean;
  /** The point that stays in view when the photo is cropped, in percent. Starts at the top middle. */
  focus?: [number, number];
  /** Background removed: may stand in front of the name on the home page. */
  cutout?: boolean;
  w: number;
  h: number;
  src: Sizes;
};

const l = (en: string, sw: string): L => ({ en, sw });
const known = files as unknown as Record<string, { w: number; h: number; src: Sizes }>;
/** Size details of a starting photo. Looked up on every load, because the addresses change when a file changes. */
export const startingFile = (id: string) => (Object.hasOwn(known, id) ? known[id] : undefined);

const sample = (id: string, cat: Category, title: L, more: Partial<SitePhoto> = {}): SitePhoto => ({ id, cat, title, sample: true, ...known[id], ...more });

const photos: SitePhoto[] = [
  sample('elephant-hero.jpg', 'safari', l('Golden Hour Giant', 'Jitu la Machweo')),
  sample('gown-ivory.webp', 'weddings', l('The Ivory Gown', 'Gauni Jeupe')),
  sample('lion-gaze.webp', 'safari', l('Something Understood', 'Tumeelewana')),
  sample('corp-back.webp', 'corporate', l('Brand Portrait', 'Picha ya Chapa')),
  sample('night-shared.webp', 'events', l('Shared Sky', 'Anga Moja')),
  sample('herd.webp', 'safari', l('The Long Walk Home', 'Safari ya Kurudi Nyumbani')),
  sample('gown-sage.webp', 'weddings', l('Sage Bridesmaid', 'Msindikizaji wa Bibi Harusi')),
  sample('dust.webp', 'safari', l('Before the Dust Settled', 'Kabla Vumbi Halijatulia')),
  sample('night-umbrella.webp', 'studio', l('Clear Rain', 'Mvua Angavu')),
  sample('census.webp', 'safari', l('Census', 'Sensa')),
  sample('corp-profile.webp', 'corporate', l('Executive Profile', 'Picha ya Kiongozi')),
  sample('gown-champagne.webp', 'weddings', l('Champagne Send-off', 'Send-off ya Shampeni')),
  sample('listening.webp', 'safari', l('Listening Posture', 'Kusikiliza')),
  sample('night-cafe.webp', 'events', l('Warm Doors', 'Milango ya Joto')),
  sample('elephant-portrait.jpg', 'safari', l('Ivory & Green', 'Pembe na Kijani')),
  sample('night-lamp.webp', 'studio', l('Lamp Light', 'Mwanga wa Taa')),
  sample('corp-cap.webp', 'corporate', l('Creator Campaign', 'Kampeni ya Mtayarishaji')),
  sample('night-river.webp', 'events', l('River Rail', 'Kingo za Mto')),
  sample('night-scarf.webp', 'studio', l('Lilac Knot', 'Fundo la Zambarau')),
  sample('night-plum.webp', 'events', l('Wool Night', 'Usiku wa Sufu')),
  sample('corp-motion.webp', 'corporate', l('Motion Study', 'Mwendo')),
  sample('night-taxi.webp', 'events', l('Back Seats', 'Viti vya Nyuma')),
  sample('sample-photographer.webp', 'vincy', l('Stand-in photographer', 'Mpiga picha wa mfano'), { cutout: true }),
];

/**
 * SPOTS: the places on the site that show chosen photos. Everything else (the portfolio and the
 * photo walls) simply follows the photo list. `start` is what shows until a spot is changed in /admin.
 * A hidden or deleted photo is replaced by the next best one, so a spot is never left broken.
 */
type Spot = { page: string; name: string; help?: string; start: string[]; cat?: Category; cutout?: boolean };
const spot = (page: string, name: string, start: string[], more: Partial<Spot> = {}): Spot => ({ page, name, start, ...more });

export const SPOTS = {
  cutout: spot('Home', 'Vincy in front of his name', ['sample-photographer.webp'], { cat: 'vincy', cutout: true, help: 'A photo of Vincy with the background removed.' }),
  prints: spot('Home', 'Photos floating behind the name', ['gown-ivory.webp', 'lion-gaze.webp', 'night-cafe.webp', 'corp-profile.webp', 'elephant-portrait.jpg', 'night-umbrella.webp', 'gown-sage.webp', 'herd.webp', 'night-lamp.webp', 'gown-champagne.webp', 'corp-back.webp']),
  cards: spot('Home', 'Cards for each kind of shoot', ['gown-sage.webp', 'elephant-portrait.jpg', 'corp-profile.webp', 'night-cafe.webp', 'gown-champagne.webp', 'night-umbrella.webp'], { help: 'In order: weddings, safari, corporate, parties, studio, all work.' }),
  day: spot('Home', 'A day on safari', ['herd.webp', 'dust.webp', 'listening.webp', 'census.webp', 'lion-gaze.webp'], { cat: 'safari', help: 'Wide photos, in order: first light, morning, midday, golden hour, dusk.' }),
  slider: spot('Home', 'Curved photo slider', ['corp-cap.webp', 'gown-ivory.webp', 'lion-gaze.webp', 'night-umbrella.webp', 'corp-profile.webp', 'census.webp', 'elephant-portrait.jpg', 'night-lamp.webp', 'gown-champagne.webp', 'corp-back.webp', 'gown-sage.webp', 'herd.webp']),
  work: spot('Home', 'Vincy at work', ['dust.webp']),
  stacks: spot('Home', 'Small prints under “After the shoot”', ['night-lamp.webp', 'gown-champagne.webp', 'corp-back.webp', 'herd.webp', 'elephant-portrait.jpg', 'dust.webp', 'gown-ivory.webp', 'night-cafe.webp', 'gown-sage.webp'], { help: 'Three groups of three.' }),
  weddings: spot('Weddings', 'Top of the page', ['gown-sage.webp', 'night-cafe.webp', 'gown-ivory.webp', 'night-river.webp', 'gown-champagne.webp'], { cat: 'weddings' }),
  safari: spot('Safari', 'Top of the page', ['elephant-hero.jpg', 'lion-gaze.webp', 'herd.webp', 'dust.webp', 'census.webp', 'listening.webp', 'elephant-portrait.jpg'], { cat: 'safari' }),
  corporate: spot('Corporate', 'Top of the page', ['corp-back.webp', 'corp-profile.webp', 'corp-cap.webp', 'corp-motion.webp'], { cat: 'corporate' }),
  events: spot('Parties & Private', 'Top of the page', ['night-shared.webp', 'night-cafe.webp', 'night-river.webp', 'night-plum.webp', 'night-taxi.webp'], { cat: 'events' }),
  studio: spot('Studio', 'Top of the page', ['night-umbrella.webp', 'night-lamp.webp', 'night-scarf.webp'], { cat: 'studio' }),
  portfolio: spot('Portfolio', 'Top of the page', ['night-umbrella.webp', 'gown-ivory.webp', 'lion-gaze.webp', 'corp-back.webp', 'elephant-portrait.jpg', 'night-cafe.webp', 'gown-sage.webp', 'corp-profile.webp', 'night-lamp.webp']),
  about: spot('About', 'Top of the page', ['lion-gaze.webp', 'gown-sage.webp', 'corp-back.webp', 'elephant-portrait.jpg', 'night-lamp.webp']),
  portrait: spot('About', 'Portrait of Vincy', [], { cat: 'vincy', help: 'Also used on the home page. Shows nothing until you choose a photo.' }),
  lost: spot('Page not found', 'Top of the page', ['herd.webp', 'elephant-portrait.jpg', 'listening.webp', 'lion-gaze.webp', 'dust.webp']),
} satisfies Record<string, Spot>;
export type SpotKey = keyof typeof SPOTS;
/** How many photos a spot holds. */
export const spotSize = (k: SpotKey) => Math.max(1, SPOTS[k].start.length);

export type PhotosDoc = { photos: SitePhoto[]; spots: Partial<Record<SpotKey, string[]>> };
export const startingPhotos: PhotosDoc = { photos, spots: {} };
