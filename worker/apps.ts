/** What a phone or computer needs to install the dashboard, or one client's gallery, as an app of its own. */
import { HttpError, isExpired, type Env, type Gallery } from './lib';

const icons = (name: 'admin' | 'gallery') =>
  [192, 512].flatMap((n) => ['any', 'maskable'].map((purpose) => ({ src: `/icons/${name}-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose })));

const send = (data: unknown) =>
  new Response(JSON.stringify(data), {
    headers: { 'content-type': 'application/manifest+json', 'cache-control': 'private, no-cache', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' },
  });

export const adminApp = () =>
  send({
    id: '/admin',
    name: 'VincyPix admin',
    short_name: 'VP admin',
    start_url: '/admin',
    scope: '/admin',
    display: 'standalone',
    background_color: '#1a1410',
    theme_color: '#2b211b',
    icons: icons('admin'),
  });

/** Each gallery is its own app, with its own name. It cannot wander into another gallery or the dashboard. */
export async function galleryApp(env: Env, slug: string) {
  const g = await env.DB.prepare('SELECT * FROM galleries WHERE slug = ?1').bind(slug).first<Gallery>();
  if (!g || isExpired(g)) throw new HttpError(404, 'not_found');
  const dark = g.cover_style === 'full' || g.theme === 'dark';
  return send({
    id: `/g/${slug}`,
    name: g.title,
    short_name: g.title,
    lang: g.lang,
    start_url: `/g/${slug}`,
    scope: `/g/${slug}`,
    display: 'standalone',
    background_color: dark ? '#1a1410' : '#e2d2bf',
    theme_color: dark ? '#1a1410' : '#e2d2bf',
    icons: icons('gallery'),
  });
}
