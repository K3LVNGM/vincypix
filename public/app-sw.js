/*
  Lets the dashboard (/admin) and the client galleries (/g/...) open as apps, also without internet.
  - Pages come from the network first. The saved copy is only for when there is no connection.
  - A gallery keeps its list and the photos already looked at, in a store of its own. The store is thrown away as soon as
    the server says the gallery is closed, deleted or locked again.
  - Nothing from the dashboard's data is ever saved.
*/
const SHELL = 'vp-shell-1';
const store = (slug) => `vp-g-${slug}`;
const MOST_PHOTOS = 600;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith('vp-shell-') && name !== SHELL) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);

async function put(name, key, res) {
  try {
    await (await caches.open(name)).put(key, res);
  } catch {
    // The phone is full. Everything still works online.
  }
}
const saved = async (name, key) => ((await caches.has(name)) ? (await caches.open(name)).match(key, { ignoreVary: true }) : undefined);

/** Files that never change under the same name. */
async function kept(event, name, key) {
  const hit = await saved(name, key);
  if (hit) return hit;
  const res = await fetch(event.request);
  if (res.status === 200) event.waitUntil(put(name, key, res.clone()).then(() => trim(name)));
  return res;
}
let puts = 0;
async function trim(name) {
  if (++puts % 25) return;
  const cache = await caches.open(name);
  const keys = await cache.keys();
  const most = name === SHELL ? 80 : MOST_PHOTOS;
  // The oldest come first. The gallery's own list stays.
  for (const k of keys.filter((k) => /\/img\/|\/_astro\//.test(k.url)).slice(0, Math.max(0, keys.length - most))) await cache.delete(k);
}

async function page(event, key) {
  try {
    const res = await fetch(event.request);
    if (res.status === 200) event.waitUntil(put(SHELL, key, res.clone()));
    return res;
  } catch (err) {
    const hit = await saved(SHELL, key);
    if (hit) return hit;
    throw err;
  }
}

async function list(event, slug, key) {
  const name = store(slug);
  let res;
  try {
    res = await fetch(event.request);
  } catch (err) {
    const hit = await saved(name, key);
    if (!hit) throw err;
    const data = await hit.json();
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    // `saved` tells the page to say that these are the photos on this device.
    if (!data.expires || data.expires >= today) return new Response(JSON.stringify({ ...data, saved: true }), { headers: { 'content-type': 'application/json' } });
    await caches.delete(name);
    throw err;
  }
  if (res.status === 200) event.waitUntil(put(name, key, res.clone()));
  else if ([401, 404, 410].includes(res.status)) await caches.delete(name);
  return res;
}

function answer(event) {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  const key = url.origin + url.pathname;
  const [a, b, c, d, , size] = url.pathname.split('/').slice(1);
  if (a === '_astro' || a === 'icons') return kept(event, SHELL, key);
  if (request.mode === 'navigate' && ((a === 'admin' && !b) || (a === 'g' && b && !c))) return page(event, key);
  if (a === 'api' && b === 'g' && c && !d) return list(event, c, key);
  if (a === 'api' && b === 'g' && d === 'img' && (size === 'thumb' || size === 'web')) return kept(event, store(c), key);
}
self.addEventListener('fetch', (event) => {
  const res = answer(event);
  if (res) event.respondWith(res);
});

// The first visit loads its files before this script is in charge, so the page sends a list of them.
self.addEventListener('message', (e) => {
  if (!Array.isArray(e.data?.keep)) return;
  e.waitUntil(
    (async () => {
      for (const href of e.data.keep) {
        const url = new URL(href, location.origin);
        const isPage = /^\/(admin|g\/[^/]+)\/?$/.test(url.pathname);
        const event = { request: new Request(url), waitUntil: (p) => e.waitUntil(p) };
        try {
          await (isPage ? page(event, url.origin + url.pathname) : answer(event));
        } catch {
          // No connection. The next visit saves it.
        }
      }
    })(),
  );
});
