import PhotoSwipeLightbox from 'photoswipe/lightbox';
import 'photoswipe/style.css';
import { splitParts } from '../data/zip-parts';
import { api, ApiError, bytes, el, niceDate } from './dom';

type Photo = { id: string; w: number; h: number; name: string; size: number; album: string | null };
type Data = {
  title: string;
  client: string;
  date: string;
  lang: 'en' | 'sw';
  expires: string | null;
  downloads: boolean;
  cover: string | null;
  photos: Photo[];
  style: 'split' | 'full' | 'plain';
  theme: 'light' | 'dark';
  favourites: boolean;
  albums: { id: string; name: string }[];
  mine: { name: string; note: string; sent: boolean; photos: string[] } | null;
};

const words = {
  en: {
    enterPin: 'Enter the PIN Vincy sent you to open this gallery.',
    pin: 'PIN',
    open: 'Open gallery',
    wrongPin: 'That PIN isn’t right. Check the message from Vincy and try again.',
    tooMany: (m: number) => `Too many tries. Wait ${m} minutes, then try again.`,
    photos: (n: number) => (n === 1 ? '1 photo' : `${n} photos`),
    until: (d: string) => `Open until ${d}`,
    all: 'Download',
    allTitle: 'Download photos',
    allText: 'Your photos come as ZIP files. On a phone, use Wi-Fi and open the file from your Files or Downloads app.',
    part: (name: string, i: number, n: number) => (n > 1 ? `${name}, part ${i} of ${n}` : name),
    everything: 'All photos',
    others: 'More photos',
    heart: (i: number) => `Add photo ${i} to favourites`,
    favourites: 'Favourites',
    getThese: 'Download these',
    startTitle: 'Pick your favourites',
    startText: 'Tap the heart on the photos you love. Your name tells Vincy whose choice it is.',
    yourName: 'Your name',
    start: 'Start picking',
    noneYet: 'No favourites yet. Tap the heart on a photo to add it.',
    pickedText: 'Send the list when you are done. You can still change it and send it again.',
    note: 'Message for Vincy',
    noteHint: 'For example: these are for the album.',
    send: 'Send to Vincy',
    sent: 'Sent. Vincy can see your favourites now.',
    remove: 'Take out',
    notSaved: 'That wasn’t saved. Check your internet, then try again.',
    close: 'Close',
    save: 'Download this photo',
    empty: 'Your photos are on their way. Come back to this link soon.',
    expired: 'This gallery has closed',
    expiredText: 'Its last day has passed. Message Vincy if you still need your photos.',
    missing: 'We can’t find this gallery',
    missingText: 'Check that the whole link was copied, or ask Vincy to send it again.',
    offline: 'No connection. Check your internet, then try again.',
    server: 'The gallery didn’t load. Try again in a moment.',
    retry: 'Try again',
    contact: 'Message Vincy',
    see: 'See the photos',
    photo: (i: number, n: number) => `Photo ${i} of ${n}`,
  },
  sw: {
    enterPin: 'Weka PIN uliyotumiwa na Vincy kufungua albamu hii.',
    pin: 'PIN',
    open: 'Fungua albamu',
    wrongPin: 'PIN hiyo si sahihi. Angalia ujumbe wa Vincy kisha ujaribu tena.',
    tooMany: (m: number) => `Umejaribu mara nyingi. Subiri dakika ${m}, kisha ujaribu tena.`,
    photos: (n: number) => (n === 1 ? 'Picha 1' : `Picha ${n}`),
    until: (d: string) => `Iko wazi hadi ${d}`,
    all: 'Pakua',
    allTitle: 'Pakua picha',
    allText: 'Picha zako zinakuja kama mafaili ya ZIP. Kwenye simu, tumia Wi-Fi kisha fungua faili kwenye app ya Files au Downloads.',
    part: (name: string, i: number, n: number) => (n > 1 ? `${name}, sehemu ya ${i} kati ya ${n}` : name),
    everything: 'Picha zote',
    others: 'Picha zaidi',
    heart: (i: number) => `Weka picha ${i} kwenye vipendwa`,
    favourites: 'Vipendwa',
    getThese: 'Pakua hizi',
    startTitle: 'Chagua picha unazozipenda',
    startText: 'Gusa moyo kwenye picha unazozipenda. Jina lako linamwambia Vincy nani amechagua.',
    yourName: 'Jina lako',
    start: 'Anza kuchagua',
    noneYet: 'Bado hujachagua picha. Gusa moyo kwenye picha ili kuiongeza.',
    pickedText: 'Tuma orodha ukimaliza. Bado unaweza kuibadilisha na kuituma tena.',
    note: 'Ujumbe kwa Vincy',
    noteHint: 'Kwa mfano: hizi ni za albamu.',
    send: 'Mtumie Vincy',
    sent: 'Imetumwa. Vincy anaweza kuona vipendwa vyako sasa.',
    remove: 'Ondoa',
    notSaved: 'Haijahifadhiwa. Angalia intaneti yako, kisha ujaribu tena.',
    close: 'Funga',
    save: 'Pakua picha hii',
    empty: 'Picha zako ziko njiani. Rudi kwenye kiungo hiki hivi karibuni.',
    expired: 'Albamu hii imefungwa',
    expiredText: 'Siku yake ya mwisho imepita. Mwandikie Vincy kama bado unahitaji picha zako.',
    missing: 'Hatuoni albamu hii',
    missingText: 'Hakikisha umenakili kiungo chote, au mwombe Vincy akitume tena.',
    offline: 'Hakuna mtandao. Angalia intaneti yako, kisha ujaribu tena.',
    server: 'Albamu haijafunguka. Jaribu tena baada ya muda mfupi.',
    retry: 'Jaribu tena',
    contact: 'Mwandikie Vincy',
    see: 'Tazama picha',
    photo: (i: number, n: number) => `Picha ${i} kati ya ${n}`,
  },
};

const app = document.getElementById('app')!;
const slug = location.pathname.split('/').filter(Boolean)[1] || '';
const base = `/api/g/${encodeURIComponent(slug)}`;
let lang: 'en' | 'sw' = 'en';
const setLang = (l: unknown) => {
  lang = l === 'sw' ? 'sw' : 'en';
  document.documentElement.lang = lang;
  return words[lang];
};
const mark = () => el('a', { href: '/', className: 'mark' }, 'VincyPix');

function message(title: string, text: string, action: HTMLElement) {
  app.replaceChildren(el('section', { className: 'door' }, mark(), el('div', {}, el('h1', {}, title), el('p', { className: 'lead' }, text), action)));
}

function lock(title: string) {
  const t = words[lang];
  document.title = `${title}, VincyPix`;
  const note = el('p', { className: 'notice bad', role: 'alert', hidden: true });
  const input = el('input', { name: 'pin', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, maxLength: 12, inputMode: 'text' });
  const btn = el('button', { className: 'btn', type: 'submit' }, t.open);
  const form = el(
    'form',
    {
      onsubmit: async (e: Event) => {
        e.preventDefault();
        btn.disabled = true;
        note.hidden = true;
        try {
          await api(`${base}/unlock`, 'POST', { pin: input.value });
          await load();
        } catch (err) {
          const x = err as ApiError;
          note.textContent =
            x.code === 'wrong_pin' ? t.wrongPin : x.code === 'too_many' ? t.tooMany(Math.ceil(x.data.retryAfter / 60)) : x.code === 'offline' ? t.offline : t.server;
          note.hidden = false;
          btn.disabled = false;
          input.select();
        }
      },
    },
    el('label', { className: 'field' }, el('span', {}, t.pin), input),
    btn,
    note,
  );
  app.replaceChildren(el('section', { className: 'door' }, mark(), el('div', {}, el('h1', {}, title), el('p', { className: 'lead' }, t.enterPin), form)));
  input.focus();
}

const HEART = 'M12 20.3 4.6 13a4.9 4.9 0 0 1 0-7 5 5 0 0 1 7 0l.4.5.4-.5a5 5 0 0 1 7 0 4.9 4.9 0 0 1 0 7Z';
function heart() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', HEART);
  svg.append(path);
  return svg;
}

function popup(title: string, ...body: (HTMLElement | false | null | '')[]) {
  const d = el('dialog', { className: 'get', 'aria-label': title }, el('h2', {}, title), ...body);
  d.addEventListener('click', (e) => e.target === d && d.close());
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}

function show(d: Data) {
  const t = words[lang];
  document.title = `${d.title}, VincyPix`;
  document.documentElement.dataset.theme = d.theme;
  const cover = d.style !== 'plain' && d.photos.find((p) => p.id === d.cover);
  const facts = [d.client !== d.title && d.client, d.date && niceDate(d.date, lang)].filter(Boolean) as string[];
  const number = new Map(d.photos.map((p, i) => [p.id, i + 1]));

  /* ---------- favourites ---------- */
  let mine = d.mine;
  const picked = new Set(mine?.photos ?? []);
  const hearts = new Map<string, HTMLButtonElement>();
  const total = el('span', {});
  const press = (id: string) => hearts.get(id)?.setAttribute('aria-pressed', String(picked.has(id)));
  const count = () => {
    total.textContent = `${t.favourites} ${picked.size || ''}`.trim();
    dispatchEvent(new Event('picked'));
  };
  const askName = () =>
    new Promise<boolean>((ok) => {
      let started = false;
      const note = el('p', { className: 'notice bad', role: 'alert', hidden: true });
      const input = el('input', { required: true, maxLength: 80, autocomplete: 'name' });
      const form = el(
        'form',
        {
          onsubmit: async (e: Event) => {
            e.preventDefault();
            try {
              await api(`${base}/picks/start`, 'POST', { name: input.value });
              mine = { name: input.value, note: '', sent: false, photos: [] };
              started = true;
              box.close();
            } catch {
              note.textContent = t.notSaved;
              note.hidden = false;
            }
          },
        },
        el('label', { className: 'field' }, el('span', {}, t.yourName), input),
        note,
        el('button', { className: 'btn', type: 'submit' }, t.start),
      );
      const box = popup(t.startTitle, el('p', {}, t.startText), form);
      box.addEventListener('close', () => ok(started));
    });
  const toggle = async (id: string) => {
    if (!mine && !(await askName())) return;
    const on = !picked.has(id);
    const set = (yes: boolean) => {
      yes ? picked.add(id) : picked.delete(id);
      press(id);
      count();
    };
    set(on);
    try {
      await api(`${base}/picks/set`, 'POST', { photo: id, on });
    } catch {
      set(!on);
      popup(t.favourites, el('p', {}, t.notSaved), el('button', { className: 'btn quiet', type: 'button', onclick: (e: Event) => (e.target as HTMLElement).closest('dialog')!.close() }, t.close));
    }
  };
  const showPicks = () => {
    const list = el('ul', { className: 'mini' });
    const files = el('div', { className: 'parts' });
    const text = el('p', {});
    const send = el('button', { className: 'btn', type: 'submit' }, t.send);
    const draw = () => {
      const chosen = d.photos.filter((p) => picked.has(p.id));
      text.textContent = chosen.length ? t.pickedText : t.noneYet;
      send.disabled = !chosen.length;
      list.replaceChildren(
        ...chosen.map((p) =>
          el('li', {}, el('img', { src: `${base}/img/${p.id}/thumb`, alt: t.photo(number.get(p.id)!, d.photos.length) }), el('button', { type: 'button', 'aria-label': `${t.remove}: ${t.photo(number.get(p.id)!, d.photos.length)}`, onclick: () => toggle(p.id) }, '×')),
        ),
      );
      files.replaceChildren(...(d.downloads ? links('picks', t.getThese, chosen, 'btn quiet') : []));
    };
    const note = el('textarea', { rows: 2, maxLength: 1000, value: mine?.note ?? '', placeholder: t.noteHint });
    const said = el('p', { className: 'notice', role: 'status', hidden: true });
    const form = el(
      'form',
      {
        onsubmit: async (e: Event) => {
          e.preventDefault();
          send.disabled = true;
          try {
            await api(`${base}/picks/send`, 'POST', { note: note.value });
            mine!.note = note.value;
            said.textContent = t.sent;
          } catch {
            said.textContent = t.notSaved;
          }
          said.hidden = false;
          send.disabled = false;
        },
      },
      el('label', { className: 'field' }, el('span', {}, t.note), note),
      said,
      send,
    );
    const box = popup(t.favourites, text, list, mine && form, files, el('button', { className: 'btn quiet', type: 'button', onclick: () => box.close() }, t.close));
    draw();
    addEventListener('picked', draw);
    box.addEventListener('close', () => removeEventListener('picked', draw));
  };

  /* ---------- downloads ---------- */
  const links = (what: string, name: string, photos: Photo[], look = 'btn') => {
    const parts = splitParts(photos);
    return parts.map((part, i) =>
      el('a', { className: look, href: `${base}/zip/${what}/${i + 1}`, download: '' }, `${t.part(name, i + 1, parts.length)} (${bytes(part.reduce((n, p) => n + p.size, 0))})`),
    );
  };
  const showDownloads = () => {
    const box = popup(
      t.allTitle,
      el('p', {}, t.allText),
      el('div', { className: 'parts' }, ...links('all', t.everything, d.photos), ...albums.filter((a) => a.id).flatMap((a) => links(a.id, a.name, a.photos, 'btn quiet'))),
      el('button', { className: 'btn quiet', type: 'button', onclick: () => box.close() }, t.close),
    );
  };

  /* ---------- the photos, album by album ---------- */
  const albums = d.albums.map((a) => ({ ...a, photos: d.photos.filter((p) => p.album === a.id) })).filter((a) => a.photos.length);
  const loose = d.photos.filter((p) => !albums.some((a) => a.id === p.album));
  if (loose.length) albums.push({ id: '', name: albums.length ? t.others : '', photos: loose });
  const item = (p: Photo) => {
    const n = number.get(p.id)!;
    const s = Math.min(1, 2048 / Math.max(p.w, p.h));
    const like =
      d.favourites && el('button', { type: 'button', className: 'like', 'aria-label': t.heart(n), 'aria-pressed': String(picked.has(p.id)), onclick: () => toggle(p.id) }, heart());
    if (like) hearts.set(p.id, like);
    return el(
      'div',
      { style: `--r:${(p.w / p.h).toFixed(4)}` },
      el(
        'a',
        { href: `${base}/img/${p.id}/web`, 'data-pswp-width': Math.round(s * p.w), 'data-pswp-height': Math.round(s * p.h), 'data-id': p.id, target: '_blank' },
        el('img', { src: `${base}/img/${p.id}/thumb`, alt: t.photo(n, d.photos.length), loading: n < 9 ? 'eager' : 'lazy', decoding: 'async' }),
      ),
      like,
    );
  };
  const photos = el(
    'div',
    { id: 'photos' },
    ...albums.map((a, i) => el('section', { id: `album-${i + 1}` }, a.name && el('h2', {}, a.name), el('div', { className: 'wall' }, ...a.photos.map(item)))),
  );

  app.replaceChildren(
    el(
      'section',
      { className: `cover ${cover ? (d.style === 'full' ? 'full' : cover.h > cover.w ? 'tall' : 'wide') : ''}` },
      cover && d.style === 'full' && el('img', { src: `${base}/img/${cover.id}/web`, alt: '', width: cover.w, height: cover.h }),
      el(
        'div',
        { className: 'title' },
        mark(),
        el('div', {}, el('h1', {}, d.title), ...facts.map((f) => el('p', { className: 'lead' }, f)), d.photos.length > 0 && el('a', { className: 'btn', href: '#photos' }, t.see)),
      ),
      cover && d.style !== 'full' && el('img', { src: `${base}/img/${cover.id}/web`, alt: '', width: cover.w, height: cover.h }),
    ),
    d.photos.length
      ? el(
          'div',
          { className: 'bar' },
          el('p', {}, el('b', {}, t.photos(d.photos.length)), d.expires && el('span', {}, t.until(niceDate(d.expires, lang)))),
          el(
            'div',
            { className: 'do' },
            d.favourites && el('button', { className: 'btn quiet', type: 'button', onclick: showPicks }, heart(), total),
            d.downloads && el('button', { className: 'btn', type: 'button', onclick: showDownloads }, t.all),
          ),
          albums.length > 1 && el('nav', {}, ...albums.map((a, i) => el('a', { href: `#album-${i + 1}` }, a.name))),
        )
      : el('p', { className: 'none lead' }, t.empty),
    photos,
    el('footer', { className: 'end' }, mark()),
  );
  count();
  // The bar has one to three rows. Links to an album stop right under it.
  const bar = app.querySelector<HTMLElement>('.bar');
  if (bar) new ResizeObserver(() => photos.style.setProperty('--bar', `${bar.offsetHeight}px`)).observe(bar);

  const box = new PhotoSwipeLightbox({ gallery: photos, children: 'a[data-id]', pswpModule: () => import('photoswipe'), bgOpacity: 1 });
  const here = () => box.pswp?.currSlide?.data.element?.dataset.id ?? '';
  box.on('uiRegister', () => {
    if (d.favourites)
      box.pswp!.ui!.registerElement({
        name: 'like',
        order: 7,
        isButton: true,
        tagName: 'button',
        title: t.favourites,
        html: { isCustomSVG: true, inner: `<path d="${HEART}" transform="translate(4 4)" id="pswp__icn-like"/>`, outlineID: 'pswp__icn-like' },
        onInit: (node) => {
          const set = () => node.setAttribute('aria-pressed', String(picked.has(here())));
          box.pswp!.on('change', set);
          addEventListener('picked', set);
          box.pswp!.on('destroy', () => removeEventListener('picked', set));
        },
        onClick: async () => {
          const id = here();
          // The question for a name cannot be typed in under the viewer, so close that first.
          if (!mine) box.pswp!.close();
          await toggle(id);
        },
      });
    if (d.downloads)
      box.pswp!.ui!.registerElement({
        name: 'save',
        order: 8,
        isButton: true,
        tagName: 'a',
        title: t.save,
        html: {
          isCustomSVG: true,
          inner: '<path d="M20.5 14.3 17.1 18V10h-2.2v7.9l-3.4-3.6L10 15.7l6 6.1 6-6.1ZM23 23H9v2h14Z" id="pswp__icn-save"/>',
          outlineID: 'pswp__icn-save',
        },
        onInit: (node) => {
          node.setAttribute('download', '');
          box.pswp!.on('change', () => {
            (node as HTMLAnchorElement).href = `${base}/photo/${here()}`;
          });
        },
      });
  });
  box.init();
}

async function load() {
  try {
    const d = await api<Data>(base);
    setLang(d.lang);
    show(d);
  } catch (err) {
    const x = err as ApiError;
    const t = setLang(x.data?.lang);
    const contact = () => el('a', { className: 'btn', href: '/contact' }, t.contact);
    if (x.code === 'locked') lock(x.data.title);
    else if (x.code === 'expired') message(t.expired, t.expiredText, contact());
    else if (x.code === 'not_found') message(t.missing, t.missingText, contact());
    else message('VincyPix', x.code === 'offline' ? t.offline : t.server, el('button', { className: 'btn', type: 'button', onclick: load }, t.retry));
  }
}
load();
