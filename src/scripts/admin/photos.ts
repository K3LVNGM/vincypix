/** The photos of the public site: adding, naming and ordering them, and choosing where they show. */
import { buildContent } from '../../data/content';
import { SERVICES, type L } from '../../data/packages';
import { SPOTS, spotSize, type Category, type SitePhoto, type SpotKey } from '../../data/photos';
import { el } from '../dom';
import { uploadSitePhoto } from '../upload';
import { SERVICE_NAMES } from './packages';
import { store } from './store';
import { bothLanguages, cancel, checkbox, confirmDelete, field, form, langField, modal, redraw, select, shell, tabs, toast } from './ui';
import { dropBox } from './uploads';

const KINDS: [Category, string][] = [...SERVICES.map((k): [Category, string] => [k, SERVICE_NAMES[k]]), ['vincy', 'Vincy himself']];
const kindName = (c: Category) => KINDS.find(([k]) => k === c)![1];
/** New photos start with a plain title, so they can go online before each one is named. */
const PLAIN: Record<Category, L> = {
  weddings: { en: 'Wedding', sw: 'Harusi' },
  safari: { en: 'Safari', sw: 'Safari' },
  corporate: { en: 'Company portrait', sw: 'Picha ya kampuni' },
  events: { en: 'Celebration', sw: 'Sherehe' },
  studio: { en: 'Studio portrait', sw: 'Picha ya studio' },
  vincy: { en: 'Vincy', sw: 'Vincy' },
};

let part: 'all' | 'places' = 'all';
let kind: Category | '' = '';
let moving = '';
const lib = store('photos', () => location.hash.startsWith('#/photos') && void redraw(draw));
const thumb = (p: SitePhoto, alt = '') =>
  el('img', { src: p.src[0][1], alt, loading: 'lazy', style: p.focus ? `object-position:${p.focus[0]}% ${p.focus[1]}%` : '' });

/* ---------- one photo ---------- */
function editPhoto(p: SitePhoto) {
  let focus = p.focus;
  const dot = el('i', { style: `left:${focus?.[0] ?? 50}%;top:${focus?.[1] ?? 0}%`, hidden: !focus });
  const picture = el(
    'button',
    {
      type: 'button',
      className: 'focus',
      'aria-label': 'Choose the point that always stays in view',
      onclick: (e: MouseEvent) => {
        if (!e.detail) return; // a key press has no position
        const r = picture.getBoundingClientRect();
        focus = [Math.round(((e.clientX - r.left) / r.width) * 100), Math.round(((e.clientY - r.top) / r.height) * 100)];
        dot.hidden = false;
        dot.style.cssText = `left:${focus[0]}%;top:${focus[1]}%`;
      },
    },
    el('img', { src: (p.src[1] ?? p.src[0])[1], alt: p.title.en }),
    dot,
  );
  const d = modal(
    'Edit photo',
    el('div', {}, picture, el('p', { className: 'mute small' }, 'Tap the face or the subject. That point stays in view wherever the photo is cropped.')),
    bothLanguages(),
    form(
      'Save photo',
      [
        langField('Title', 'title', p.title, 100),
        langField('Place', 'place', p.place, 80, { help: 'For example “Serengeti”. Can stay empty.' }),
        field('Kind of shoot', select('cat', p.cat, KINDS), 'Decides which page shows it. Photos of Vincy himself stay out of the portfolio.'),
        checkbox('shown', 'Show on the site', !p.hidden),
        checkbox('sample', 'Label it as a sample photo', !!p.sample, 'For pictures that Vincy did not take.'),
        checkbox('cutout', 'The background is removed', !!p.cutout, 'Lets it stand in front of the name on the home page.'),
      ],
      async (f) => {
        await lib.save((doc) => {
          const x = doc.photos.find((y) => y.id === p.id)!;
          Object.assign(x, {
            title: { en: f.title_en, sw: f.title_sw },
            place: { en: f.place_en, sw: f.place_sw },
            cat: f.cat,
            hidden: !f.shown,
            sample: !!f.sample,
            cutout: !!f.cutout,
            focus,
          });
        });
        d.close();
      },
      cancel(),
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'textbtn',
        onclick: () =>
          confirmDelete('Delete this photo?', 'It leaves the site at once, and another photo takes its place where it was used. You can get it back under “Earlier versions”.', 'Delete photo', async () => {
            await lib.save((doc) => (doc.photos = doc.photos.filter((x) => x.id !== p.id)), 'Photo deleted');
            d.close();
          }),
      },
      'Delete this photo',
    ),
  );
}

/* ---------- adding ---------- */
function addBox() {
  let cat: Category = kind || 'weddings';
  let place: L = { en: '', sw: '' };
  const fresh: SitePhoto[] = [];
  return dropBox({
    label: 'Add photos',
    help: 'Choose JPG, PNG or WebP files, or drop them here. New photos go to the front.',
    before: (files) =>
      new Promise((ok) => {
        let go = false;
        const d = modal(
          files.length === 1 ? 'Add 1 photo' : `Add ${files.length} photos`,
          form(
            'Add to the site',
            [
              field('Kind of shoot', select('cat', cat, KINDS), 'For all of these photos. You can change each one later.'),
              field('Place', el('input', { name: 'place', maxLength: 80, placeholder: 'Serengeti' }), 'Can stay empty.'),
            ],
            async (f) => {
              cat = f.cat as Category;
              place = { en: f.place.trim(), sw: '' };
              go = true;
              d.close();
            },
            cancel(),
          ),
        );
        d.addEventListener('close', () => ok(go));
      }),
    send: async (file) => {
      const { cutout, ...up } = await uploadSitePhoto(file);
      fresh.push({ ...up, cat, title: PLAIN[cat], ...(place.en && { place }), ...(cutout && { cutout }) });
    },
    after: async (added) => {
      if (!added) return;
      const batch = fresh.splice(0);
      await lib.save((doc) => doc.photos.unshift(...batch), `${added === 1 ? '1 photo is' : `${added} photos are`} on the site`);
    },
  });
}

/* ---------- all photos ---------- */
function allPhotos() {
  const all = lib.doc.photos;
  const list = all.filter((p) => !kind || p.cat === kind);
  const samples = all.filter((p) => p.sample && !p.hidden && p.cat !== 'vincy');
  const real = all.some((p) => !p.sample && !p.hidden && p.cat !== 'vincy');
  const put = (before: string) => {
    const id = moving;
    moving = '';
    lib.quick((doc) => {
      const [x] = doc.photos.splice(doc.photos.findIndex((p) => p.id === id), 1);
      const last = list.filter((p) => p.id !== id).pop();
      const at = before ? doc.photos.findIndex((p) => p.id === before) : doc.photos.findIndex((p) => p.id === last?.id) + 1;
      doc.photos.splice(at, 0, x);
    }, 'Order saved');
  };
  const again = () => void redraw(draw);
  return [
    addBox(),
    samples.length && real
      ? el(
          'div',
          { className: 'share' },
          el('div', {}, el('h2', {}, 'Your own photos are in'), el('p', {}, `${samples.length} sample photos still show on the site. Hide them and your photos take their places.`)),
          el('button', { type: 'button', className: 'btn', onclick: () => lib.quick((doc) => doc.photos.forEach((p) => p.sample && p.cat !== 'vincy' && (p.hidden = true)), 'The sample photos are hidden') }, 'Hide all sample photos'),
        )
      : null,
    el(
      'div',
      { className: 'tabs', role: 'group', 'aria-label': 'Kind of shoot' },
      ...[['', 'All'] as const, ...KINDS].map(([k, name]) =>
        el(
          'button',
          {
            type: 'button',
            'aria-pressed': String(k === kind),
            onclick: () => {
              kind = k;
              moving = '';
              again();
            },
          },
          `${name} ${k ? all.filter((p) => p.cat === k).length : all.length}`,
        ),
      ),
    ),
    moving
      ? el(
          'div',
          { className: 'moving', role: 'status' },
          el('p', {}, 'Tap the photo it should come before.'),
          el('div', { className: 'btns' }, el('button', { type: 'button', className: 'btn', onclick: () => put('') }, 'Put it last'), el('button', { type: 'button', className: 'btn', onclick: () => ((moving = ''), again()) }, 'Cancel')),
        )
      : null,
    list.length
      ? el(
          'ul',
          { className: `grid ${moving ? 'placing' : ''}` },
          ...list.map((p) =>
            el(
              'li',
              { className: [p.hidden && 'closed', p.id === moving && 'held'].filter(Boolean).join(' ') },
              el('button', { type: 'button', className: 'shot', 'aria-label': moving ? `Put it before ${p.title.en}` : `Edit ${p.title.en}`, disabled: p.id === moving, onclick: () => (moving ? put(p.id) : editPhoto(p)) }, thumb(p)),
              el('p', {}, p.title.en),
              el('p', { className: 'mute' }, [!kind && kindName(p.cat), p.hidden ? 'hidden' : p.sample && 'sample'].filter(Boolean).join(', ') || '\u00a0'),
              moving
                ? null
                : el(
                    'div',
                    {},
                    el('button', { type: 'button', onclick: () => editPhoto(p), 'aria-label': `Edit ${p.title.en}` }, 'Edit'),
                    el('button', { type: 'button', onclick: () => ((moving = p.id), again()), 'aria-label': `Move ${p.title.en}` }, 'Move'),
                  ),
            ),
          ),
        )
      : el('div', { className: 'empty' }, el('p', {}, 'No photos of this kind yet.')),
  ];
}

/* ---------- where they show ---------- */
function choose(key: SpotKey, shown: SitePhoto[]) {
  const s: { name: string; help?: string; cat?: Category; cutout?: boolean } = SPOTS[key];
  const size = spotSize(key);
  let ids = [...new Set(shown.map((p) => p.id))];
  const own = s.cat === 'vincy';
  const options = lib.doc.photos.filter((p) => !p.hidden && (own ? p.cat === 'vincy' : p.cat !== 'vincy' || key === 'work') && (!s.cutout || p.cutout));
  // The kind that fits the spot comes first.
  if (s.cat) options.sort((a, b) => Number(b.cat === s.cat) - Number(a.cat === s.cat));
  const grid = el('div', { className: 'chooser' });
  const count = el('p', { role: 'status' });
  const show = () => {
    count.textContent = size === 1 ? 'Choose one photo.' : `${ids.length} of ${size} chosen. Tap to add or remove. The numbers are the order.`;
    grid.replaceChildren(
      ...options.map((p) => {
        const at = ids.indexOf(p.id);
        return el(
          'button',
          {
            type: 'button',
            'aria-pressed': String(at >= 0),
            'aria-label': p.title.en,
            onclick: () => {
              if (at >= 0) ids.splice(at, 1);
              else if (size === 1) ids = [p.id];
              else if (ids.length < size) ids.push(p.id);
              else return toast(`This place holds ${size} photos. Tap one of them first to take it out.`);
              show();
            },
          },
          thumb(p),
          at >= 0 && el('b', {}, size === 1 ? '✓' : String(at + 1)),
        );
      }),
    );
  };
  show();
  const d = modal(
    s.name,
    s.help ? el('p', { className: 'mute' }, s.help) : '',
    count,
    options.length ? grid : el('p', { className: 'notice' }, s.cutout ? 'Add a photo of Vincy with the background removed first. Save it as PNG, and choose “Vincy himself” when you add it.' : own ? 'Add a photo first and choose “Vincy himself” as its kind.' : 'Add photos first.'),
    form(
      'Save choice',
      [],
      async () => {
        await lib.save((doc) => void (doc.spots[key] = ids));
        d.close();
      },
      cancel(),
    ),
    lib.doc.spots[key]
      ? el(
          'button',
          {
            type: 'button',
            className: 'textbtn',
            onclick: () => {
              lib.quick((doc) => void delete doc.spots[key]);
              d.close();
            },
          },
          'Go back to the standard choice',
        )
      : '',
  );
}

function places() {
  const { spot } = buildContent({ photos: lib.doc });
  const pages = [...new Set(Object.values(SPOTS).map((s) => s.page))];
  return [
    el('p', { className: 'mute' }, 'The portfolio and the photo walls show every photo of their kind, in the order under “All photos”. Here you choose the rest.'),
    ...pages.map((page) =>
      el(
        'section',
        { className: 'spots' },
        el('h2', {}, page),
        ...(Object.keys(SPOTS) as SpotKey[])
          .filter((k) => SPOTS[k].page === page)
          .map((k) => {
            const shown = spot(k);
            return el(
              'div',
              { className: 'spot' },
              el('div', {}, el('h3', {}, SPOTS[k].name), el('div', { className: 'strip' }, ...shown.map((p) => thumb(p)), shown.length ? null : el('p', { className: 'mute' }, 'Nothing chosen'))),
              el('button', { type: 'button', className: 'btn quiet', 'aria-label': `Change: ${page}, ${SPOTS[k].name}`, onclick: () => choose(k, shown) }, 'Change'),
            );
          }),
      ),
    ),
  ];
}

function draw() {
  shell(
    'photos',
    el(
      'div',
      { className: 'head' },
      el('div', {}, el('h1', {}, 'Photos on the site'), el('p', { className: 'mute' }, 'What you save here shows on the site within seconds.')),
      el('div', { className: 'btns' }, el('a', { className: 'btn quiet', href: part === 'all' ? '/portfolio' : '/', target: '_blank' }, 'See the site'), el('button', { type: 'button', className: 'btn quiet', onclick: lib.versions }, 'Earlier versions')),
    ),
    tabs('Photos', [
      ['All photos', '#/photos', part === 'all'],
      ['Where they show', '#/photos/places', part === 'places'],
    ]),
    ...(part === 'all' ? allPhotos() : places()),
  );
}

export async function photosView(id: string) {
  part = id === 'places' ? 'places' : 'all';
  moving = '';
  await lib.load();
  draw();
}
