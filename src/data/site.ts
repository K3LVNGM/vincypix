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
  // TODO(Vincy): replace with real details
  phone: '+255 700 000 000',
  whatsapp: '255700000000', // digits only, used for wa.me links
  email: 'hello@vincypix.com',
  studioAddress: 'Studio address, Arusha, Tanzania',
  mapQuery: 'Arusha, Tanzania',
  hours: { en: 'Mon – Sat · 9:00 – 18:00', sw: 'Jumatatu – Jumamosi · 3:00 asubuhi – 12:00 jioni' },
  socials: {
    instagram: 'https://instagram.com/',
    facebook: 'https://facebook.com/',
    tiktok: 'https://tiktok.com/',
    youtube: 'https://youtube.com/',
  },
  stats: { weddings: 150, safaris: 60, clients: 400, years: 8 },
  // Cloudflare Turnstile site key. The default is Cloudflare's public TEST key (always passes).
  turnstileSiteKey: import.meta.env.PUBLIC_TURNSTILE_SITE_KEY || '1x00000000000000000000AA',
} as const;

export const waLink = (text = '') =>
  `https://wa.me/${site.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
