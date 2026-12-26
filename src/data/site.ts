/**
 * ─────────────────────────────────────────────────────────────
 *  VINCYPIX — BUSINESS DETAILS
 *  Edit this file to change contacts shown across the whole site.
 * ─────────────────────────────────────────────────────────────
 */
export const site = {
  name: 'VincyPix',
  photographer: 'Vincy',
  city: 'Arusha',
  country: 'Tanzania',
  // TODO(Vincy): fill in the real details. Anything left empty is hidden across the site.
  phone: '', // e.g. '+255 7xx xxx xxx'
  whatsapp: '', // digits only, used for wa.me links, e.g. '2557xxxxxxxx'
  email: '',
  studioAddress: 'Arusha, Tanzania',
  hours: { en: 'Mon to Sat, 9:00 to 18:00', sw: 'Jumatatu hadi Jumamosi, saa 3:00 asubuhi hadi 12:00 jioni' },
  socials: [] as string[], // full profile links, e.g. 'https://instagram.com/…'
  // Cloudflare Turnstile site key. Without one the spam check is not shown.
  turnstileSiteKey: (import.meta.env.PUBLIC_TURNSTILE_SITE_KEY || '') as string,
};

export const waLink = (text = '') =>
  `https://wa.me/${site.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
