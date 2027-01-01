/** Installing a private page as an app. Loaded first, because the browser makes its offer early. */
type Offer = Event & { prompt(): Promise<unknown> };
let offer: Offer | null = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e as Offer;
});
addEventListener('appinstalled', () => document.documentElement.classList.add('installed'));

/** True inside the installed app. */
export const inApp = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
if (inApp) document.documentElement.classList.add('installed');

export type Device = 'apple' | 'android' | 'computer';
export const device: Device =
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'apple' : /Android/.test(navigator.userAgent) ? 'android' : 'computer';

/** Opens the browser's own question. Where there is none, such as on an iPhone, the page explains the steps. */
export async function install(explain: (on: Device) => void) {
  if (!offer) return explain(device);
  const o = offer;
  offer = null; // it works once
  await o.prompt();
}

/** Starts the helper that makes the page open without internet, and hands it what this visit has loaded so far. */
export async function startWorker(scope: string, before?: () => Promise<unknown>) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('/app-sw.js', { scope });
    await before?.();
    const worker = reg.active ?? reg.waiting ?? reg.installing;
    const keep = [location.pathname, ...performance.getEntriesByType('resource').map((r) => r.name)].filter((u) => new URL(u, location.origin).origin === location.origin);
    worker?.postMessage({ keep: [...new Set(keep)] });
    if (inApp) await navigator.storage?.persist?.();
  } catch (err) {
    console.warn('no offline helper', err);
  }
}
