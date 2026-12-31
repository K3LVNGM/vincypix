/** Private client galleries: the list, one gallery with its albums, and the favourites that clients send. */
import { api, bytes, el, niceDate } from '../dom';
import { targetName, uploadPhoto } from '../upload';
import { cancel, confirmDelete, copy, explain, field, form, modal, redraw, select, shell, toast } from './ui';
import { makeSample, SAMPLE } from './sample';
import { dropBox } from './uploads';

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
  favourites: boolean;
  cover_style: 'split' | 'full' | 'plain';
  theme: 'light' | 'dark';
  cover_id: string | null;
  last_opened_at: number | null;
  photo_count: number;
  bytes: number;
  preview: string | null;
  sent_lists: number;
};
type Photo = { id: string; filename: string; width: number; height: number; bytes: number; album: string | null };
type Album = { id: string; name: string };
type Picks = { id: string; name: string; note: string; sent_at: number | null; updated_at: number; photos: string[] };

const state = (g: Gallery) =>
  g.expired ? 'Closed' : !g.photo_count ? 'No photos yet' : g.expires_on ? `Open until ${niceDate(g.expires_on)}` : 'Open, no closing date';

/** Asks first, because the photos go too. */
const askDelete = (g: Gallery, photos: number, done: () => unknown) =>
  confirmDelete(
    `Delete ${g.title}?`,
    photos
      ? `The gallery and its ${photos === 1 ? 'photo' : `${photos} photos`} will be deleted for good, and the client’s link stops working. Make sure you have your own copies first. This can’t be undone.`
      : 'It has no photos yet. The client’s link stops working. This can’t be undone.',
    'Delete gallery',
    async () => {
      await api(`/api/admin/galleries/${g.id}`, 'DELETE');
      await done();
      toast('Gallery deleted');
    },
  );

export async function listView() {
  const d = await api<{ galleries: Gallery[]; used: number; limit: number }>('/api/admin/galleries');
  const share = Math.min(100, (d.used / d.limit) * 100);
  shell(
    'galleries',
    el(
      'div',
      { className: 'head' },
      el('h1', {}, 'Client galleries'),
      el(
        'div',
        { className: 'btns' },
        el('button', { className: 'btn', type: 'button', onclick: () => editGallery() }, 'New gallery'),
        d.galleries.some((g) => g.title === SAMPLE) ? null : el('button', { className: 'btn quiet', type: 'button', onclick: makeSample }, 'Make a sample gallery'),
      ),
    ),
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
                el('span', { className: 'name' }, el('b', {}, g.title), el('span', {}, state(g)), g.sent_lists ? el('span', { className: 'got' }, g.sent_lists === 1 ? 'Favourites received' : `${g.sent_lists} lists of favourites received`) : null),
                el('span', { className: 'num' }, g.photo_count ? `${g.photo_count === 1 ? '1 photo' : `${g.photo_count} photos`}, ${bytes(g.bytes)}` : ''),
              ),
              el('button', { className: 'textbtn', type: 'button', 'aria-label': `Delete ${g.title}`, onclick: () => askDelete(g, g.photo_count, () => redraw(listView)) }, 'Delete'),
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
          field('Favourites', select('favourites', g && !g.favourites ? 'off' : 'on', [['on', 'Client can pick favourites'], ['off', 'Off']]), 'They tap hearts and send you the list, for an album or for editing.'),
        ),
        el(
          'div',
          { className: 'two' },
          field('Opening', select('cover_style', g?.cover_style || 'split', [['split', 'Title beside the cover photo'], ['full', 'Title on a full-screen photo'], ['plain', 'Title only, no cover photo']])),
          field('Background', select('theme', g?.theme || 'light', [['light', 'Light'], ['dark', 'Dark']])),
        ),
        field('Language for the client', select('lang', g?.lang || 'en', [['en', 'English'], ['sw', 'Kiswahili']])),
      ],
      async (f) => {
        const data = { ...f, download_mode: f.download_mode ?? g?.download_mode, downloads: f.downloads === 'on', favourites: f.favourites === 'on' };
        if (g) {
          await api(`/api/admin/galleries/${g.id}`, 'PUT', data);
          d.close();
          await redraw(() => galleryView(g.id));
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

/* ---------- the message to the client ---------- */
function shareText(g: Gallery, link: string) {
  if (g.lang === 'sw')
    return [`Habari${g.client_name ? ` ${g.client_name}` : ''}, picha zako ziko tayari!`, link, g.pin && `PIN: ${g.pin}`, g.expires_on && `Albamu iko wazi hadi ${niceDate(g.expires_on, 'sw')}.`, 'Vincy']
      .filter(Boolean)
      .join('\n');
  return [`Hi${g.client_name ? ` ${g.client_name}` : ''}, your photos are ready!`, link, g.pin && `PIN: ${g.pin}`, g.expires_on && `The gallery is open until ${niceDate(g.expires_on)}.`, 'Vincy']
    .filter(Boolean)
    .join('\n');
}

/* ---------- albums ---------- */
function editAlbums(g: Gallery, albums: Album[]) {
  const items: { id?: string; name: string }[] = albums.map((a) => ({ ...a }));
  if (!items.length) items.push({ name: '' });
  const box = el('div', { className: 'lines' });
  const draw = (focus?: number) => {
    box.replaceChildren(
      ...items.map((a, i) =>
        el(
          'div',
          { className: 'line' },
          el('input', { value: a.name, maxLength: 60, 'aria-label': `Album ${i + 1}`, placeholder: 'Ceremony', oninput: (e: Event) => (a.name = (e.target as HTMLInputElement).value) }),
          el('button', { type: 'button', className: 'icon', 'aria-label': `Move album ${i + 1} up`, disabled: i === 0, onclick: () => (([items[i - 1], items[i]] = [items[i], items[i - 1]]), draw()) }, '↑'),
          el('button', { type: 'button', className: 'icon', 'aria-label': `Remove album ${i + 1}`, onclick: () => (items.splice(i, 1), draw()) }, '×'),
        ),
      ),
      el('button', { type: 'button', className: 'btn quiet', onclick: () => (items.push({ name: '' }), draw(items.length - 1)) }, 'Add an album'),
    );
    if (focus !== undefined) box.children[focus].querySelector('input')?.focus();
  };
  draw();
  const d = modal(
    'Albums in this gallery',
    el('p', {}, 'Split a big gallery into parts, such as Getting ready, Ceremony and Party. Removing an album keeps its photos.'),
    form(
      'Save albums',
      [box],
      async () => {
        await api(`/api/admin/galleries/${g.id}/albums`, 'PUT', { albums: items.filter((a) => a.name.trim()) });
        d.close();
        await redraw(() => galleryView(g.id));
        toast('Albums saved');
      },
      cancel(),
    ),
  );
}

/* ---------- favourites from the client ---------- */
function showPicks(g: Gallery, list: Picks, photos: Photo[]) {
  const chosen = photos.filter((p) => list.photos.includes(p.id));
  const names = chosen.map((p) => p.filename.replace(/\.[^.]*$/, '')).join(', ');
  const d = modal(
    `${list.name}’s favourites`,
    list.note ? el('p', { className: 'notice' }, list.note) : '',
    el('p', { className: 'mute' }, 'Copy the file names and paste them into the search of Lightroom or your computer to find the originals.'),
    el('div', { className: 'btns' }, el('button', { type: 'button', className: 'btn', disabled: !chosen.length, onclick: () => copy(names, 'File names copied') }, 'Copy file names'), cancel('Close')),
    el('ul', { className: 'grid small' }, ...chosen.map((p) => el('li', {}, el('img', { src: `/api/admin/photos/${p.id}/thumb`, alt: '', loading: 'lazy' }), el('p', { title: p.filename }, p.filename)))),
    el(
      'button',
      {
        type: 'button',
        className: 'textbtn',
        onclick: () =>
          confirmDelete('Delete this list?', `${list.name} would have to choose again. The photos stay.`, 'Delete list', async () => {
            await api(`/api/admin/galleries/${g.id}/unpick`, 'POST', { list: list.id });
            d.close();
            await redraw(() => galleryView(g.id));
          }),
      },
      'Delete this list',
    ),
  );
}

/* ---------- one gallery ---------- */
let open = ''; // which album is on screen, '' = all
let chosen: Set<string> | null = null; // photos ticked in "Select photos"
let current = '';

export async function galleryView(id: string) {
  const { gallery: g, photos, albums, picks } = await api<{ gallery: Gallery; photos: Photo[]; albums: Album[]; picks: Picks[] }>(`/api/admin/galleries/${id}`);
  if (current !== id) {
    current = id;
    open = '';
    chosen = null;
  }
  if (!albums.some((a) => a.id === open)) open = '';
  const link = `${location.origin}/g/${g.slug}`;
  const text = shareText(g, link);
  const cover = photos.some((p) => p.id === g.cover_id) ? g.cover_id : photos[0]?.id;
  const again = () => redraw(() => (location.hash === `#/g/${id}` ? galleryView(id) : undefined));
  /** Runs a change, shows the gallery again, and says what happened. */
  const act = (run: () => Promise<unknown>, done: string) => async () => {
    try {
      await run();
      await again();
      toast(done);
    } catch (err) {
      toast(explain(err));
    }
  };

  const have = new Set(photos.map((p) => p.filename));
  const album = open;
  const drop = dropBox({
    label: album ? `Add photos to ${albums.find((a) => a.id === album)!.name}` : 'Add photos',
    help: 'Choose JPG, PNG or WebP files, or drop them here.',
    skip: (f) => have.has(targetName(f, g.download_mode)),
    send: (f) => uploadPhoto(g.id, f, g.download_mode, album),
    after: async (added, skipped) => {
      await again();
      toast(`${added} added${skipped ? `, ${skipped} already here` : ''}`);
    },
  });

  const shown = photos.filter((p) => !open || p.album === open);
  const ticked = () => [...(chosen ?? [])].filter((x) => photos.some((p) => p.id === x));
  const photoCard = (p: Photo) => {
    const img = el('img', { src: `/api/admin/photos/${p.id}/thumb`, alt: p.filename, loading: 'lazy' });
    if (chosen)
      return el(
        'li',
        {},
        el(
          'button',
          {
            type: 'button',
            className: 'shot',
            'aria-pressed': String(chosen.has(p.id)),
            onclick: (e: Event) => {
              chosen!.has(p.id) ? chosen!.delete(p.id) : chosen!.add(p.id);
              (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(chosen!.has(p.id)));
              count();
            },
          },
          img,
        ),
        el('p', { title: p.filename }, p.filename),
      );
    return el(
      'li',
      {},
      img,
      el('p', { title: p.filename }, p.filename),
      el(
        'div',
        {},
        p.id === cover
          ? el('span', { className: 'iscover' }, 'Cover')
          : el('button', { type: 'button', 'aria-label': `Use ${p.filename} as cover`, onclick: act(() => api(`/api/admin/galleries/${g.id}/cover`, 'POST', { photo: p.id }), 'Cover changed') }, 'Use as cover'),
        el(
          'button',
          {
            type: 'button',
            'aria-label': `Delete ${p.filename}`,
            onclick: () =>
              confirmDelete('Delete this photo?', `${p.filename} will be removed for you and the client. This can’t be undone.`, 'Delete photo', async () => {
                await api(`/api/admin/photos/${p.id}`, 'DELETE');
                await again();
              }),
          },
          'Delete',
        ),
      ),
    );
  };

  /* The bar that appears while photos are being selected. */
  const counter = el('b', {});
  const needsSome: HTMLButtonElement[] = [];
  const count = () => {
    const n = ticked().length;
    counter.textContent = n === 1 ? '1 selected' : `${n} selected`;
    needsSome.forEach((b) => (b.disabled = !n));
  };
  const some = (label: string, onclick: () => void) => {
    const b = el('button', { type: 'button', className: 'btn', onclick }, label);
    needsSome.push(b);
    return b;
  };
  const moveTo = () => {
    const ids = ticked();
    const d = modal(
      ids.length === 1 ? 'Move 1 photo' : `Move ${ids.length} photos`,
      form(
        'Move',
        [field('To album', select('album', '', [...albums.map((a): [string, string] => [a.id, a.name]), ['', 'No album']]))],
        async (f) => {
          await api(`/api/admin/galleries/${g.id}/move`, 'POST', { photos: ids, album: f.album });
          chosen = null;
          d.close();
          await again();
          toast('Photos moved');
        },
        cancel(),
      ),
    );
    d.querySelector('select')!.selectedIndex = 0;
  };
  const selecting =
    chosen &&
    el(
      'div',
      { className: 'moving' },
      counter,
      el(
        'div',
        { className: 'btns' },
        el('button', { type: 'button', className: 'btn', onclick: () => (shown.forEach((p) => chosen!.add(p.id)), void again()) }, 'Select all'),
        albums.length ? some('Move to album', moveTo) : null,
        some('Delete', () => {
          const ids = ticked();
          confirmDelete(ids.length === 1 ? 'Delete 1 photo?' : `Delete ${ids.length} photos?`, 'They will be removed for you and the client. This can’t be undone.', 'Delete photos', async () => {
            await api(`/api/admin/galleries/${g.id}/remove`, 'POST', { photos: ids });
            chosen = null;
            await again();
          });
        }),
        el('button', { type: 'button', className: 'btn', onclick: () => ((chosen = null), void again()) }, 'Done'),
      ),
    );

  const opened = g.last_opened_at ? `Client last opened it on ${niceDate(new Date(g.last_opened_at * 1000).toISOString().slice(0, 10))}` : 'The client hasn’t opened it yet';
  shell(
    'galleries',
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
    picks.length
      ? el(
          'section',
          {},
          el('h2', { className: 'count' }, 'Favourites from the client'),
          el(
            'ul',
            { className: 'people' },
            ...picks.map((l) =>
              el(
                'li',
                {},
                el('div', {}, el('b', {}, l.name), el('p', { className: 'mute' }, `${l.photos.length === 1 ? '1 photo' : `${l.photos.length} photos`}, ${l.sent_at ? `sent to you on ${niceDate(new Date(l.sent_at * 1000).toISOString().slice(0, 10))}` : 'still choosing'}`)),
                el('button', { type: 'button', className: 'btn quiet', onclick: () => showPicks(g, l, photos) }, 'See the list'),
              ),
            ),
          ),
        )
      : null,
    drop,
    el(
      'section',
      { className: 'photos' },
      el(
        'div',
        { className: 'head' },
        el('h2', {}, photos.length === 1 ? '1 photo' : `${photos.length} photos`),
        el(
          'div',
          { className: 'btns' },
          el('button', { type: 'button', className: 'btn quiet', onclick: () => editAlbums(g, albums) }, albums.length ? 'Edit albums' : 'Make albums'),
          photos.length && !chosen ? el('button', { type: 'button', className: 'btn quiet', onclick: () => ((chosen = new Set()), void again()) }, 'Select photos') : null,
        ),
      ),
      albums.length
        ? el(
            'div',
            { className: 'tabs', role: 'group', 'aria-label': 'Albums' },
            ...[{ id: '', name: 'All' }, ...albums].map((a) =>
              el('button', { type: 'button', 'aria-pressed': String(a.id === open), onclick: () => ((open = a.id), void again()) }, `${a.name} ${photos.filter((p) => !a.id || p.album === a.id).length}`),
            ),
          )
        : null,
      selecting,
      shown.length ? el('ul', { className: 'grid' }, ...shown.map(photoCard)) : open ? el('div', { className: 'empty' }, el('p', {}, 'No photos in this album yet. Add some above, or select photos under “All” and move them here.')) : null,
    ),
    el(
      'section',
      { className: 'danger' },
      el(
        'button',
        {
          className: 'btn quiet',
          type: 'button',
          onclick: () => askDelete(g, photos.length, () => (location.hash = '#/')),
        },
        'Delete gallery',
      ),
    ),
  );
  count();
}
