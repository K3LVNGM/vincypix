import PhotoSwipeLightbox from 'photoswipe/lightbox';
import 'photoswipe/style.css';
import { api, ApiError, bytes, el, niceDate } from './dom';

type Photo = { id: string; w: number; h: number; name: string; size: number };
type Data = {
  title: string;
  client: string;
  date: string;
  lang: 'en' | 'sw';
  expires: string | null;
  downloads: boolean;
  cover: string | null;
  photos: Photo[];
  parts: { count: number; bytes: number }[];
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
    all: 'Download all',
    allTitle: 'Download all photos',
    allText: 'Your photos come as ZIP files. On a phone, use Wi-Fi and open the file from your Files or Downloads app.',
    part: (i: number, n: number) => (n > 1 ? `Part ${i} of ${n}` : 'All photos'),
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
    all: 'Pakua zote',
    allTitle: 'Pakua picha zote',
    allText: 'Picha zako zinakuja kama mafaili ya ZIP. Kwenye simu, tumia Wi-Fi kisha fungua faili kwenye app ya Files au Downloads.',
    part: (i: number, n: number) => (n > 1 ? `Sehemu ya ${i} kati ya ${n}` : 'Picha zote'),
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

function show(d: Data) {
  const t = words[lang];
  document.title = `${d.title}, VincyPix`;
  const cover = d.photos.find((p) => p.id === d.cover);
  const facts = [d.client !== d.title && d.client, d.date && niceDate(d.date, lang)].filter(Boolean) as string[];

  const dialog = el(
    'dialog',
    { className: 'get', 'aria-labelledby': 'getTitle' },
    el('h2', { id: 'getTitle' }, t.allTitle),
    el('p', {}, t.allText),
    el(
      'div',
      { className: 'parts' },
      ...d.parts.map((p, i) =>
        el(
          'a',
          { className: 'btn', href: `${base}/zip/${i + 1}`, download: '' },
          `${t.part(i + 1, d.parts.length)} (${bytes(p.bytes)})`,
        ),
      ),
    ),
    el('button', { className: 'btn quiet', type: 'button', onclick: () => dialog.close() }, t.close),
  );
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());

  const wall = el(
    'div',
    { className: 'wall', id: 'photos' },
    ...d.photos.map((p, i) =>
      el(
        'a',
        {
          href: `${base}/img/${p.id}/web`,
          style: `--r:${(p.w / p.h).toFixed(4)}`,
          'data-pswp-width': Math.round(Math.min(1, 2048 / Math.max(p.w, p.h)) * p.w),
          'data-pswp-height': Math.round(Math.min(1, 2048 / Math.max(p.w, p.h)) * p.h),
          'data-id': p.id,
          target: '_blank',
        },
        el('img', { src: `${base}/img/${p.id}/thumb`, alt: t.photo(i + 1, d.photos.length), loading: i < 8 ? 'eager' : 'lazy', decoding: 'async' }),
      ),
    ),
  );

  app.replaceChildren(
    el(
      'section',
      { className: `cover ${cover ? (cover.h > cover.w ? 'tall' : 'wide') : ''}` },
      el(
        'div',
        { className: 'title' },
        mark(),
        el('div', {}, el('h1', {}, d.title), ...facts.map((f) => el('p', { className: 'lead' }, f)), d.photos.length > 0 && el('a', { className: 'btn', href: '#photos' }, t.see)),
      ),
      cover && el('img', { src: `${base}/img/${cover.id}/web`, alt: '', width: cover.w, height: cover.h }),
    ),
    d.photos.length
      ? el(
          'div',
          { className: 'bar wrap' },
          el('p', {}, el('b', {}, t.photos(d.photos.length)), d.expires && el('span', {}, t.until(niceDate(d.expires, lang)))),
          d.downloads && el('button', { className: 'btn', type: 'button', onclick: () => dialog.showModal() }, t.all),
        )
      : el('p', { className: 'wrap section lead' }, t.empty),
    wall,
    dialog,
    el('footer', { className: 'wrap end' }, mark()),
  );

  const box = new PhotoSwipeLightbox({ gallery: wall, children: 'a', pswpModule: () => import('photoswipe'), bgOpacity: 1 });
  if (d.downloads) {
    box.on('uiRegister', () => {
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
            (node as HTMLAnchorElement).href = `${base}/photo/${box.pswp!.currSlide?.data.element?.dataset.id}`;
          });
        },
      });
    });
  }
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
