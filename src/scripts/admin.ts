import { api, ApiError, bytes, el, niceDate } from './dom';
import { ACCEPT, targetName, uploadPhoto } from './upload';

type Gallery = {
  id: string;
  slug: string;
  title: string;
  client_name: string;
  event_date: string;
  lang: 'en' | 'sw';
  pin: string;
  expires_on: string | null;
  expired: boolean;
  download_mode: 'high' | 'original';
  downloads: boolean;
  cover_id: string | null;
  last_opened_at: number | null;
  photo_count: number;
  bytes: number;
  preview: string | null;
};
type Photo = { id: string; filename: string; width: number; height: number; bytes: number };
type User = { id: string; name: string; email: string; role: 'owner' | 'member' };

const app = document.getElementById('app')!;
let me: User | null = null;
let uploading = false;
addEventListener('beforeunload', (e) => uploading && e.preventDefault());

const problems: Record<string, string> = {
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
};
const explain = (err: unknown) => problems[err instanceof ApiError ? err.code : (err as Error).message] || problems.server;

const field = (label: string, input: HTMLElement, help?: string) => el('label', { className: 'field' }, el('span', {}, label), input, help ? el('small', {}, help) : null);
const select = (name: string, value: string, options: [string, string][], disabled = false) => {
  const s = el('select', { name, disabled }, ...options.map(([v, t]) => el('option', { value: v }, t)));
  s.value = value;
  return s;
};

/** A form that shows its own errors and locks its button while saving. */
function form(label: string, children: (HTMLElement | null)[], save: (data: Record<string, string>) => Promise<void>, extra?: HTMLElement) {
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

function modal(title: string, ...body: (HTMLElement | string)[]) {
  const d = el('dialog', { 'aria-label': title }, el('h2', {}, title), ...body);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
const cancel = () => el('button', { className: 'btn quiet', type: 'button', onclick: (e: Event) => (e.target as HTMLElement).closest('dialog')!.close() }, 'Cancel');
const confirmDelete = (title: string, text: string, label: string, run: () => Promise<void>) => {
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
function toast(text: string) {
  document.querySelector('.toast')?.remove();
  const t = el('p', { className: 'toast', role: 'status' }, text);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), 3500);
}
async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    const area = el('textarea', { value: text, rows: 6, readOnly: true });
    modal('Copy this text', el('label', { className: 'field' }, area), cancel());
    area.select();
  }
}

/* ---------- sign-in ---------- */
/** The real password never leaves this device: only a key stretched from it is sent. */
async function stretch(email: string, password: string) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const out = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt: enc.encode(`vincypix:${email.trim().toLowerCase()}`) },
    base,
    256,
  );
  return [...new Uint8Array(out)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const door = (...children: HTMLElement[]) => app.replaceChildren(el('main', { className: 'door' }, el('a', { href: '/', className: 'mark' }, 'VincyPix'), el('div', {}, ...children)));

function signIn() {
  door(
    el('h1', {}, 'Client galleries'),
    form(
      'Sign in',
      [
        field('Email', el('input', { name: 'email', type: 'email', required: true, autocomplete: 'username' })),
        field('Password', el('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password' })),
      ],
      async (d) => {
        await api('/api/admin/login', 'POST', { email: d.email, key: await stretch(d.email, d.password) });
        await start();
      },
    ),
  );
}

async function acceptInvite(token: string) {
  try {
    const inv = await api<{ reset: boolean; email: string | null; name: string | null }>('/api/admin/invite', 'POST', { token });
    door(
      el('h1', {}, inv.reset ? 'Choose a new password' : 'Create your sign-in'),
      form(
        inv.reset ? 'Save password' : 'Create sign-in',
        [
          inv.reset ? null : field('Your name', el('input', { name: 'name', required: true, autocomplete: 'name' })),
          field('Email', el('input', { name: 'email', type: 'email', required: true, autocomplete: 'username', value: inv.email || '', readOnly: inv.reset })),
          field(
            'Password',
            el('input', { name: 'password', type: 'password', required: true, minLength: 10, autocomplete: 'new-password' }),
            'At least 10 characters. Three or four random words work well.',
          ),
        ],
        async (d) => {
          await api('/api/admin/invite', 'POST', { token, name: d.name, email: d.email, key: await stretch(d.email, d.password) });
          history.replaceState(null, '', '/admin');
          await start();
        },
      ),
    );
  } catch (err) {
    door(el('h1', {}, 'This link doesn’t work'), el('p', { className: 'lead' }, explain(err)), el('p', {}, el('a', { href: '/admin', className: 'btn' }, 'Go to sign in')));
  }
}

/* ---------- shell ---------- */
function shell(...content: (HTMLElement | null)[]) {
  app.replaceChildren(
    el(
      'header',
      { className: 'top' },
      el('a', { href: '#/', className: 'mark' }, 'VincyPix'),
      el(
        'nav',
        {},
        el('a', { href: '#/' }, 'Galleries'),
        el('a', { href: '#/team' }, 'Team'),
        el(
          'button',
          {
            type: 'button',
            onclick: async () => {
              await api('/api/admin/logout', 'POST', {}).catch(() => {});
              me = null;
              signIn();
            },
          },
          'Sign out',
        ),
      ),
    ),
    el('main', { className: 'page' }, ...content),
  );
  scrollTo(0, 0);
}

/* ---------- gallery list ---------- */
const state = (g: Gallery) =>
  g.expired ? 'Closed' : !g.photo_count ? 'No photos yet' : g.expires_on ? `Open until ${niceDate(g.expires_on)}` : 'Open, no closing date';

async function listView() {
  const d = await api<{ galleries: Gallery[]; used: number; limit: number }>('/api/admin/galleries');
  const share = Math.min(100, (d.used / d.limit) * 100);
  shell(
    el('div', { className: 'head' }, el('h1', {}, 'Client galleries'), el('button', { className: 'btn', type: 'button', onclick: () => editGallery() }, 'New gallery')),
    el(
      'div',
      { className: 'storage' },
      el('p', {}, el('b', {}, `${d.used ? bytes(d.used) : '0 MB'} used`), ` of ${bytes(d.limit)}`),
      el('div', { className: `meter ${share > 90 ? 'full' : ''}`, role: 'img', 'aria-label': `${Math.round(share)}% of storage used` }, el('i', { style: `width:${share}%` })),
      share > 90 ? el('p', { className: 'notice bad' }, 'Storage is almost full. Delete old galleries to make room.') : null,
    ),
    d.galleries.length
      ? el(
          'ul',
          { className: 'list' },
          ...d.galleries.map((g) =>
            el(
              'li',
              {},
              el(
                'a',
                { href: `#/g/${g.id}`, className: g.expired ? 'closed' : '' },
                g.preview ? el('img', { src: `/api/admin/photos/${g.preview}/thumb`, alt: '', loading: 'lazy' }) : el('span', { className: 'blank' }),
                el('span', { className: 'name' }, el('b', {}, g.title), el('span', {}, state(g))),
                el('span', { className: 'num' }, g.photo_count ? `${g.photo_count === 1 ? '1 photo' : `${g.photo_count} photos`}, ${bytes(g.bytes)}` : ''),
              ),
            ),
          ),
        )
      : el('div', { className: 'empty' }, el('h2', {}, 'Make your first gallery'), el('p', {}, 'Name it, add the photos, then send your client the link and PIN.')),
  );
}

const newPin = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

function editGallery(g?: Gallery, hasPhotos = false) {
  const pin = el('input', { name: 'pin', value: g ? g.pin : newPin(), maxLength: 12, autocomplete: 'off', spellcheck: false });
  const d = modal(
    g ? 'Gallery settings' : 'New gallery',
    form(
      g ? 'Save changes' : 'Create gallery',
      [
        field('Gallery name', el('input', { name: 'title', required: true, maxLength: 120, value: g?.title || '', placeholder: 'Amina & Joel' })),
        el(
          'div',
          { className: 'two' },
          field('Client', el('input', { name: 'client_name', maxLength: 120, value: g?.client_name || '' })),
          field('Date of the shoot', el('input', { name: 'event_date', type: 'date', value: g?.event_date || '' })),
        ),
        el(
          'div',
          { className: 'two' },
          field('PIN', pin, 'Leave empty to let anyone with the link in.'),
          field('Closes after', el('input', { name: 'expires_on', type: 'date', value: g ? g.expires_on || '' : inDays(60) }), 'Leave empty to keep it open. Closing never deletes photos.'),
        ),
        field(
          'Photo size for download',
          select(
            'download_mode',
            g?.download_mode || 'high',
            [
              ['high', 'High quality, about 2 to 3 MB each'],
              ['original', 'Original files, full size'],
            ],
            hasPhotos,
          ),
          hasPhotos ? 'Fixed once photos are in the gallery.' : 'High quality prints well up to A3 and saves a lot of storage.',
        ),
        el(
          'div',
          { className: 'two' },
          field('Downloads', select('downloads', g && !g.downloads ? 'off' : 'on', [['on', 'Client can download'], ['off', 'View only']])),
          field('Language for the client', select('lang', g?.lang || 'en', [['en', 'English'], ['sw', 'Kiswahili']])),
        ),
      ],
      async (f) => {
        const data = { ...f, download_mode: f.download_mode ?? g?.download_mode, downloads: f.downloads === 'on' };
        if (g) {
          await api(`/api/admin/galleries/${g.id}`, 'PUT', data);
          d.close();
          await route();
          toast('Changes saved');
        } else {
          const { id } = await api('/api/admin/galleries', 'POST', data);
          d.close();
          location.hash = `#/g/${id}`;
        }
      },
      cancel(),
    ),
  );
}

/* ---------- one gallery ---------- */
function shareText(g: Gallery, link: string) {
  if (g.lang === 'sw')
    return [`Habari${g.client_name ? ` ${g.client_name}` : ''}, picha zako ziko tayari!`, link, g.pin && `PIN: ${g.pin}`, g.expires_on && `Albamu iko wazi hadi ${niceDate(g.expires_on, 'sw')}.`, 'Vincy']
      .filter(Boolean)
      .join('\n');
  return [`Hi${g.client_name ? ` ${g.client_name}` : ''}, your photos are ready!`, link, g.pin && `PIN: ${g.pin}`, g.expires_on && `The gallery is open until ${niceDate(g.expires_on)}.`, 'Vincy']
    .filter(Boolean)
    .join('\n');
}

async function galleryView(id: string) {
  const { gallery: g, photos } = await api<{ gallery: Gallery; photos: Photo[] }>(`/api/admin/galleries/${id}`);
  const link = `${location.origin}/g/${g.slug}`;
  const text = shareText(g, link);
  const cover = photos.some((p) => p.id === g.cover_id) ? g.cover_id : photos[0]?.id;

  const input = el('input', { type: 'file', accept: ACCEPT.join(','), multiple: true, className: 'sr', id: 'files', onchange: () => send([...input.files!]) });
  const progress = el('div', { className: 'progress', role: 'status' });
  const drop = el(
    'div',
    { className: 'drop' },
    input,
    el('label', { htmlFor: 'files', className: 'btn' }, 'Add photos'),
    el('p', {}, 'Choose JPG, PNG or WebP files, or drop them here.'),
    progress,
  );
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    send([...(e.dataTransfer?.files || [])]);
  });

  async function send(files: File[]) {
    if (uploading || !files.length) return;
    const have = new Set(photos.map((p) => p.filename));
    const failed: { file: File; why: string }[] = [];
    const queue: File[] = [];
    let skipped = 0;
    for (const f of files) {
      if (!ACCEPT.includes(f.type)) failed.push({ file: f, why: 'Only JPG, PNG and WebP photos can be added.' });
      else if (have.has(targetName(f, g.download_mode))) skipped++;
      else queue.push(f);
    }
    const total = queue.length;
    let done = 0;
    let stop = '';
    uploading = true;
    input.disabled = true;
    drop.classList.add('busy');
    const bar = el('i');
    const line = el('p', {}, '');
    progress.replaceChildren(el('div', { className: 'meter' }, bar), line);
    const tick = () => {
      bar.style.width = `${total ? (done / total) * 100 : 100}%`;
      line.textContent = `Adding photo ${Math.min(done + 1, total)} of ${total}. Keep this page open.`;
    };
    tick();
    const worker = async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        if (stop) failed.push({ file: f, why: stop });
        else
          try {
            await uploadPhoto(g.id, f, g.download_mode);
          } catch (err) {
            failed.push({ file: f, why: explain(err) });
            if (err instanceof ApiError && ['storage_full', 'signed_out'].includes(err.code)) stop = explain(err);
          }
        done++;
        if (done < total) tick();
      }
    };
    // Two at a time keeps phones responsive and slow connections steady.
    await Promise.all([worker(), worker()]);
    uploading = false;
    if (location.hash !== `#/g/${id}`) return;
    await galleryView(id);
    const added = total - failed.filter((f) => ACCEPT.includes(f.file.type)).length;
    toast(`${added} added${skipped ? `, ${skipped} already here` : ''}${failed.length ? `, ${failed.length} not added` : ''}`);
    if (failed.length)
      modal(
        failed.length === 1 ? '1 photo wasn’t added' : `${failed.length} photos weren’t added`,
        el('ul', { className: 'failed' }, ...failed.slice(0, 50).map((f) => el('li', {}, el('b', {}, f.file.name), ` ${f.why}`))),
        el('p', {}, 'To try again, choose the same files. Photos that are already here are skipped.'),
        el('div', { className: 'btns' }, cancel()),
      );
  }

  const opened = g.last_opened_at ? `Client last opened it on ${niceDate(new Date(g.last_opened_at * 1000).toISOString().slice(0, 10))}` : 'The client hasn’t opened it yet';
  shell(
    el('p', {}, el('a', { href: '#/' }, 'All galleries')),
    el(
      'div',
      { className: 'head' },
      el('div', {}, el('h1', {}, g.title), el('p', { className: 'mute' }, `${state({ ...g, photo_count: photos.length })}. ${opened}.`)),
      el('button', { className: 'btn quiet', type: 'button', onclick: () => editGallery(g, photos.length > 0) }, 'Settings'),
    ),
    el(
      'section',
      { className: 'share' },
      el('div', {}, el('h2', {}, 'Send to client'), el('p', { className: 'link' }, link), el('p', {}, g.pin ? `PIN: ${g.pin}` : 'No PIN. Anyone with the link can open it.')),
      el(
        'div',
        { className: 'btns' },
        el('a', { className: 'btn', href: `https://wa.me/?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener' }, 'Send on WhatsApp'),
        el('button', { className: 'btn quiet', type: 'button', onclick: () => copy(text, 'Message copied') }, 'Copy message'),
        el('a', { className: 'btn quiet', href: link, target: '_blank', rel: 'noopener' }, 'Preview'),
      ),
    ),
    drop,
    photos.length > 0
      ? el(
          'section',
          {},
          el('h2', { className: 'count' }, photos.length === 1 ? '1 photo' : `${photos.length} photos`),
          el(
            'ul',
            { className: 'grid' },
            ...photos.map((p) =>
              el(
                'li',
                {},
                el('img', { src: `/api/admin/photos/${p.id}/thumb`, alt: p.filename, loading: 'lazy' }),
                el('p', { title: p.filename }, p.filename),
                el(
                  'div',
                  {},
                  p.id === cover
                    ? el('span', { className: 'iscover' }, 'Cover')
                    : el(
                        'button',
                        {
                          type: 'button',
                          'aria-label': `Use ${p.filename} as cover`,
                          onclick: async () => {
                            try {
                              await api(`/api/admin/galleries/${g.id}/cover`, 'POST', { photo: p.id });
                              const y = scrollY;
                              await galleryView(id);
                              scrollTo(0, y);
                              toast('Cover changed');
                            } catch (err) {
                              toast(explain(err));
                            }
                          },
                        },
                        'Use as cover',
                      ),
                  el(
                    'button',
                    {
                      type: 'button',
                      'aria-label': `Delete ${p.filename}`,
                      onclick: () =>
                        confirmDelete('Delete this photo?', `${p.filename} will be removed for you and the client. This can’t be undone.`, 'Delete photo', async () => {
                          await api(`/api/admin/photos/${p.id}`, 'DELETE');
                          const y = scrollY;
                          await galleryView(id);
                          scrollTo(0, y);
                        }),
                    },
                    'Delete',
                  ),
                ),
              ),
            ),
          ),
        )
      : null,
    el(
      'section',
      { className: 'danger' },
      el(
        'button',
        {
          className: 'btn quiet',
          type: 'button',
          onclick: () =>
            confirmDelete(
              `Delete ${g.title}?`,
              `The gallery and its ${photos.length} photos will be deleted for good. Make sure you have your own copies first. This can’t be undone.`,
              'Delete gallery',
              async () => {
                await api(`/api/admin/galleries/${g.id}`, 'DELETE');
                location.hash = '#/';
                toast('Gallery deleted');
              },
            ),
        },
        'Delete gallery',
      ),
    ),
  );
}

/* ---------- team ---------- */
async function teamView() {
  const { users } = await api<{ users: User[] }>('/api/admin/team');
  const owner = me?.role === 'owner';
  const makeLink = async (user?: User) => {
    try {
      const { token } = await api('/api/admin/team', 'POST', user ? { user: user.id } : {});
      const url = `${location.origin}/admin#invite=${token}`;
      modal(
        user ? `Password link for ${user.name}` : 'Invite link',
        el('p', {}, user ? 'Send this to them so they can choose a new password.' : 'Send this to the person you want to add. They choose their own password.'),
        el('p', { className: 'link' }, url),
        el('p', { className: 'mute' }, 'Works once, for 7 days.'),
        el('div', { className: 'btns' }, el('button', { className: 'btn', type: 'button', onclick: () => copy(url, 'Link copied') }, 'Copy link'), cancel()),
      );
    } catch (err) {
      toast(explain(err));
    }
  };
  shell(
    el('div', { className: 'head' }, el('h1', {}, 'Team'), owner ? el('button', { className: 'btn', type: 'button', onclick: () => makeLink() }, 'Invite someone') : null),
    el(
      'ul',
      { className: 'people' },
      ...users.map((u) =>
        el(
          'li',
          {},
          el('div', {}, el('b', {}, u.name), el('p', { className: 'mute' }, `${u.email}, ${u.role === 'owner' ? 'owner' : 'can manage galleries'}`)),
          owner && u.id !== me!.id
            ? el(
                'div',
                { className: 'btns' },
                el('button', { className: 'btn quiet', type: 'button', onclick: () => makeLink(u) }, 'New password link'),
                el(
                  'button',
                  {
                    className: 'btn quiet',
                    type: 'button',
                    onclick: () =>
                      confirmDelete(`Remove ${u.name}?`, 'They will be signed out and can’t sign in again. Galleries stay as they are.', 'Remove', async () => {
                        await api(`/api/admin/team/${u.id}`, 'DELETE');
                        await teamView();
                      }),
                  },
                  'Remove',
                ),
              )
            : null,
        ),
      ),
    ),
  );
}

/* ---------- routing ---------- */
async function route() {
  if (!me) return;
  document.querySelectorAll('dialog').forEach((d) => d.close());
  const [, area, id] = location.hash.split('/');
  try {
    if (area === 'g' && id) await galleryView(id);
    else if (area === 'team') await teamView();
    else await listView();
  } catch (err) {
    if (err instanceof ApiError && err.code === 'signed_out') {
      me = null;
      signIn();
    } else
      shell(
        el('h1', {}, err instanceof ApiError && err.code === 'not_found' ? 'This gallery doesn’t exist' : 'This page didn’t load'),
        el('p', { className: 'lead' }, err instanceof ApiError && err.code === 'not_found' ? 'It may have been deleted.' : explain(err)),
        el('p', {}, el('a', { href: '#/', className: 'btn' }, 'All galleries')),
      );
  }
}
async function start() {
  const invite = new URLSearchParams(location.hash.slice(1)).get('invite');
  if (invite) return acceptInvite(invite);
  try {
    me = (await api<{ user: User }>('/api/admin/me')).user;
    await route();
  } catch (err) {
    if (err instanceof ApiError && err.code === 'signed_out') signIn();
    else door(el('h1', {}, 'Client galleries'), el('p', { className: 'lead' }, explain(err)), el('button', { className: 'btn', type: 'button', onclick: start }, 'Try again'));
  }
}
addEventListener('hashchange', () => (location.hash.startsWith('#invite=') ? start() : route()));
start();
