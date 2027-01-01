/** Building blocks shared by every part of the dashboard. */
import { ApiError, el } from '../dom';
import { install, type Device } from '../install';

export type User = { id: string; name: string; email: string; role: 'owner' | 'member' };
export const app = document.getElementById('app')!;
/** Who is signed in, and whether photos are still on their way up. */
export const now: { me: User | null; uploading: boolean } = { me: null, uploading: false };
addEventListener('beforeunload', (e) => now.uploading && e.preventDefault());

export const problems: Record<string, string> = {
  offline: 'No connection. Check your internet, then try again.',
  server: 'Something went wrong on the server. Try again in a moment.',
  wrong_login: 'That email and password don’t match. Check both and try again.',
  too_many: 'Too many tries. Wait 15 minutes, then try again.',
  invite: 'This link has expired or was already used. Ask for a new one.',
  email: 'Enter a full email address, like name@example.com.',
  email_used: 'Someone already uses that email. Sign in, or use another email.',
  name: 'Enter your name.',
  title: 'Give the gallery a name.',
  pin: 'Use 4 to 12 letters or numbers for the PIN, with no spaces.',
  mode_locked: 'The photo size can’t change once photos are in the gallery.',
  not_configured: 'The site is missing its secret key. Run the deploy again to create it.',
  storage_full: 'Storage is full. Delete an old gallery to make room.',
  unreadable: 'This file can’t be opened as a photo.',
  changed: 'Someone else saved a change just now. Close this, look at the new version, then make your change again.',
  package_name: 'Give the package a name.',
  addon_name: 'Give the extra a name.',
  price: 'Use whole numbers for the prices.',
  photo_title: 'Give the photo a title.',
  photo_gone: 'One of these photos is no longer stored. Reload the page and try again.',
  too_long: 'That is more than fits here. Remove something first.',
  album: 'Give the album a name.',
};
export const explain = (err: unknown) => problems[err instanceof ApiError ? err.code : (err as Error).message] || problems.server;

export const field = (label: string, input: HTMLElement, help?: string) => el('label', { className: 'field' }, el('span', {}, label), input, help ? el('small', {}, help) : null);
export const select = (name: string, value: string, options: [string, string][], disabled = false) => {
  const s = el('select', { name, disabled }, ...options.map(([v, t]) => el('option', { value: v }, t)));
  s.value = value;
  return s;
};

/** A form that shows its own errors and locks its button while saving. */
export function form(label: string, children: (HTMLElement | null)[], save: (data: Record<string, string>) => Promise<void>, extra?: HTMLElement) {
  const note = el('p', { className: 'notice bad', role: 'alert', hidden: true });
  const btn = el('button', { className: 'btn', type: 'submit' }, label);
  return el(
    'form',
    {
      className: 'stack',
      onsubmit: async (e: Event) => {
        e.preventDefault();
        btn.disabled = true;
        note.hidden = true;
        try {
          await save(Object.fromEntries(new FormData(e.target as HTMLFormElement)) as Record<string, string>);
        } catch (err) {
          note.textContent = explain(err);
          note.hidden = false;
        }
        btn.disabled = false;
      },
    },
    ...children,
    note,
    el('div', { className: 'btns' }, btn, extra),
  );
}

export function modal(title: string, ...body: (HTMLElement | string)[]) {
  const d = el('dialog', { 'aria-label': title }, el('h2', {}, title), ...body);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
export const cancel = (label = 'Cancel') => el('button', { className: 'btn quiet', type: 'button', onclick: (e: Event) => (e.target as HTMLElement).closest('dialog')!.close() }, label);
export const confirmDelete = (title: string, text: string, label: string, run: () => Promise<void>) => {
  const d = modal(
    title,
    form(
      label,
      [el('p', {}, text)],
      async () => {
        await run();
        d.close();
      },
      cancel(),
    ),
  );
};
let toastTimer = 0;
export function toast(text: string) {
  document.querySelector('.toast')?.remove();
  const t = el('p', { className: 'toast', role: 'status' }, text);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), 3500);
}
export async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    const area = el('textarea', { value: text, rows: 6, readOnly: true });
    modal('Copy this text', el('label', { className: 'field' }, area), cancel());
    area.select();
  }
}

export const door = (...children: HTMLElement[]) =>
  app.replaceChildren(el('main', { className: 'door' }, el('a', { href: '/', className: 'mark' }, 'VincyPix'), el('div', {}, ...children)));

const STEPS: Record<Device, string[]> = {
  apple: ['Tap the Share button in Safari. It can sit under the three dots.', 'Choose Add to Home Screen.', 'Tap Add. The app may ask you to sign in once.'],
  android: ['Open the browser menu, the three dots at the top.', 'Choose Install app or Add to Home screen.', 'Tap Install.'],
  computer: ['In Chrome or Edge, click the install icon at the end of the address bar.', 'In Safari on a Mac, choose File, then Add to Dock.'],
};
const explainInstall = (on: Device) => modal('Install the admin app', el('ol', { className: 'steps' }, ...STEPS[on].map((s) => el('li', {}, s))), el('div', { className: 'btns' }, cancel('Close')));

const AREAS = [
  ['galleries', '#/', 'Galleries'],
  ['photos', '#/photos', 'Photos'],
  ['packages', '#/packages', 'Packages'],
  ['team', '#/team', 'Team'],
] as const;
export function shell(area: (typeof AREAS)[number][0], ...content: (HTMLElement | null)[]) {
  app.replaceChildren(
    el(
      'header',
      { className: 'top' },
      el('a', { href: '#/', className: 'mark' }, 'VincyPix'),
      el('nav', { 'aria-label': 'Dashboard' }, ...AREAS.map(([id, href, name]) => el('a', { href, 'aria-current': id === area ? 'page' : null }, name))),
      el(
        'div',
        { className: 'me' },
        el('button', { type: 'button', className: 'get-app', onclick: () => install(explainInstall) }, 'Install app'),
        el('button', { type: 'button', onclick: () => dispatchEvent(new Event('signout')) }, 'Sign out'),
      ),
    ),
    el('main', { className: 'page' }, ...content),
  );
  // On a phone the chosen tab can sit outside the row.
  document.querySelectorAll<HTMLElement>('.tabs').forEach((row) => {
    const on = row.querySelector<HTMLElement>('[aria-current], [aria-pressed="true"]');
    if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  });
}
/** Draws a page again without losing the place on it. */
export async function redraw(view: () => Promise<void> | void) {
  // Drawing now would take the progress bar away.
  if (now.uploading) return toast('Wait until all photos are in.');
  const y = scrollY;
  await view();
  scrollTo(0, y);
}

/* ---------- pieces for editing the site ---------- */
type Both = { en: string; sw: string };
export const checkbox = (name: string, label: string, on: boolean, help?: string) =>
  el('label', { className: 'check' }, el('input', { type: 'checkbox', name, checked: on }), el('span', {}, label, help ? el('small', {}, help) : null));

export const tabs = (label: string, items: [name: string, href: string, on: boolean][]) =>
  el('nav', { className: 'tabs', 'aria-label': label }, ...items.map(([name, href, on]) => el('a', { href, 'aria-current': on ? 'page' : null }, name)));

/** English and Kiswahili share one form. This switch decides which of the two is on screen. */
export function bothLanguages() {
  const button = (lang: 'en' | 'sw', name: string) =>
    el(
      'button',
      {
        type: 'button',
        'aria-pressed': String(lang === 'en'),
        onclick: (e: Event) => {
          const b = e.target as HTMLElement;
          b.closest('dialog')!.dataset.lang = lang;
          b.parentElement!.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        },
      },
      name,
    );
  return el('div', { className: 'langs', role: 'group', 'aria-label': 'Language' }, button('en', 'English'), button('sw', 'Kiswahili'));
}
export function langField(label: string, name: string, value: Both | undefined, max: number, more: { help?: string; rows?: number } = {}) {
  const one = (lang: 'en' | 'sw') => {
    const props = { name: `${name}_${lang}`, maxLength: max, value: value?.[lang] ?? '', placeholder: lang === 'sw' ? (value?.en ?? '') : '' };
    return el(
      'label',
      { className: `field in-${lang}` },
      el('span', {}, label),
      more.rows ? el('textarea', { ...props, rows: more.rows }) : el('input', props),
      more.help || lang === 'sw' ? el('small', {}, lang === 'sw' ? 'Leave empty to show the English text.' : more.help!) : null,
    );
  };
  return el('div', {}, one('en'), one('sw'));
}
