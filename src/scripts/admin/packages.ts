/** Editing the packages, prices and wedding extras of the public site. */
import { fmtTZS, fmtUSD, SERVICES, type AddOn, type L, type Pkg, type ServiceKey } from '../../data/packages';
import { el } from '../dom';
import { store } from './store';
import { bothLanguages, cancel, checkbox, confirmDelete, form, langField, modal, redraw, shell, tabs } from './ui';

export const SERVICE_NAMES: Record<ServiceKey, string> = { weddings: 'Weddings', safari: 'Safari', corporate: 'Corporate', events: 'Parties & Private', studio: 'Studio' };
type Tab = ServiceKey | 'extras';
const TABS: [Tab, string][] = [...SERVICES.map((k): [Tab, string] => [k, SERVICE_NAMES[k]]), ['extras', 'Wedding extras']];
let tab: Tab = 'weddings';
const packs = store('packages', () => location.hash.startsWith('#/packages') && void redraw(draw));

const priceLine = (p: { tzs: number; usd: number; unit?: L }) =>
  [p.tzs ? fmtTZS(p.tzs) : 'Price on request', p.usd ? fmtUSD(p.usd) : '', p.unit?.en].filter(Boolean).join(', ');
const digits = (s: string) => Number(s.replace(/\D/g, '')) || 0;
/** A price field that puts the thousands commas in while typing. */
const money = (name: string, value: number) =>
  el('input', {
    name,
    inputMode: 'numeric',
    autocomplete: 'off',
    maxLength: 14,
    value: value ? value.toLocaleString('en-US') : '',
    oninput: (e: Event) => {
      const input = e.target as HTMLInputElement;
      const n = digits(input.value);
      input.value = n ? n.toLocaleString('en-US') : '';
    },
  });
const moneyFields = (p?: { tzs: number; usd: number }) =>
  el(
    'div',
    { className: 'two' },
    el('label', { className: 'field' }, el('span', {}, 'Price in TZS'), money('tzs', p?.tzs ?? 0), el('small', {}, 'Leave empty to show “Price on request”.')),
    el('label', { className: 'field' }, el('span', {}, 'Price in USD'), money('usd', p?.usd ?? 0), el('small', {}, 'Leave empty to show only TZS.')),
  );
const swap = <T,>(list: T[], i: number, by: number) => ([list[i], list[i + by]] = [list[i + by], list[i]]);

/** "What's included": one line for each item, in the language that is showing. */
function featureList(start: L[]) {
  const box = el('div', { className: 'lines' });
  const items = start.map((f) => ({ ...f }));
  if (!items.length) items.push({ en: '', sw: '' });
  const draw = (focus?: number) => {
    box.replaceChildren(
      ...items.map((f, i) =>
        el(
          'div',
          { className: 'line' },
          ...(['en', 'sw'] as const).map((lang) =>
            el('input', {
              className: `in-${lang}`,
              value: f[lang],
              maxLength: 200,
              'aria-label': `Item ${i + 1}, ${lang === 'en' ? 'English' : 'Kiswahili'}`,
              placeholder: lang === 'sw' ? f.en : '',
              oninput: (e: Event) => (f[lang] = (e.target as HTMLInputElement).value),
              onkeydown: (e: KeyboardEvent) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                items.splice(i + 1, 0, { en: '', sw: '' });
                draw(i + 1);
              },
            }),
          ),
          el('button', { type: 'button', className: 'icon', 'aria-label': `Move item ${i + 1} up`, disabled: i === 0, onclick: () => (swap(items, i, -1), draw()) }, '↑'),
          el('button', { type: 'button', className: 'icon', 'aria-label': `Remove item ${i + 1}`, onclick: () => (items.splice(i, 1), draw()) }, '×'),
        ),
      ),
      el('button', { type: 'button', className: 'btn quiet', onclick: () => (items.push({ en: '', sw: '' }), draw(items.length - 1)) }, 'Add a line'),
    );
    if (focus !== undefined) [...box.children[focus].querySelectorAll('input')].find((x) => x.offsetParent)?.focus();
  };
  draw();
  return { box, items };
}

function editPackage(service: ServiceKey, p?: Pkg) {
  const lines = featureList(p?.features ?? []);
  const d = modal(
    p ? `Edit ${p.name.en}` : `New package, ${SERVICE_NAMES[service]}`,
    bothLanguages(),
    form(
      p ? 'Save package' : 'Add package',
      [
        langField('Name', 'name', p?.name, 80),
        moneyFields(p),
        langField('Next to the price', 'unit', p?.unit, 120, { help: 'For example “per day” or “up to 5 people”. Can stay empty.' }),
        langField('Short description', 'summary', p?.summary, 300, { rows: 2 }),
        el('fieldset', {}, el('legend', {}, 'What’s included'), lines.box),
        checkbox('featured', 'Recommended', !!p?.featured, 'Stands out in a dark card. One package per kind of shoot.'),
        checkbox('shown', 'Show on the site', !p?.hidden),
      ],
      async (f) => {
        const next: Pkg = {
          id: p?.id ?? '',
          name: { en: f.name_en, sw: f.name_sw },
          tzs: digits(f.tzs),
          usd: digits(f.usd),
          unit: { en: f.unit_en, sw: f.unit_sw },
          summary: { en: f.summary_en, sw: f.summary_sw },
          features: lines.items,
          featured: !!f.featured,
          hidden: !f.shown,
        };
        await packs.save((doc) => {
          const list = doc.services[service];
          if (next.featured) list.forEach((x) => (x.featured = false));
          const at = list.findIndex((x) => x.id === p?.id);
          if (at < 0) list.push(next);
          else list[at] = next;
        }, next.hidden ? 'Saved. It’s hidden from the site.' : undefined);
        d.close();
      },
      cancel(),
    ),
    p
      ? el(
          'button',
          {
            type: 'button',
            className: 'textbtn',
            onclick: () =>
              confirmDelete(`Delete ${p.name.en}?`, 'It leaves the site at once. You can get it back under “Earlier versions”.', 'Delete package', async () => {
                await packs.save((doc) => (doc.services[service] = doc.services[service].filter((x) => x.id !== p.id)), 'Package deleted');
                d.close();
              }),
          },
          'Delete this package',
        )
      : '',
  );
}

function editExtra(a?: AddOn) {
  const d = modal(
    a ? `Edit ${a.name.en}` : 'New wedding extra',
    bothLanguages(),
    form(
      a ? 'Save extra' : 'Add extra',
      [langField('Name', 'name', a?.name, 120), moneyFields(a)],
      async (f) => {
        const next: AddOn = { id: a?.id ?? '', name: { en: f.name_en, sw: f.name_sw }, tzs: digits(f.tzs), usd: digits(f.usd) };
        await packs.save((doc) => {
          const at = doc.addOns.findIndex((x) => x.id === a?.id);
          if (at < 0) doc.addOns.push(next);
          else doc.addOns[at] = next;
        });
        d.close();
      },
      cancel(),
    ),
    a
      ? el(
          'button',
          {
            type: 'button',
            className: 'textbtn',
            onclick: () =>
              confirmDelete(`Delete ${a.name.en}?`, 'It leaves the site at once. You can get it back under “Earlier versions”.', 'Delete extra', async () => {
                await packs.save((doc) => (doc.addOns = doc.addOns.filter((x) => x.id !== a.id)), 'Extra deleted');
                d.close();
              }),
          },
          'Delete this extra',
        )
      : '',
  );
}

type Item = { id: string; name: L; tzs: number; usd: number };
function card(item: Item, i: number, count: number, more: (HTMLElement | string | null)[], edit: () => void, move: (by: number) => void) {
  return el(
    'li',
    { className: 'card' },
    el('div', {}, el('h2', {}, item.name.en), el('p', { className: 'price' }, priceLine(item)), ...more),
    el(
      'div',
      { className: 'btns' },
      el('button', { type: 'button', className: 'btn quiet', 'aria-label': `Edit ${item.name.en}`, onclick: edit }, 'Edit'),
      el('button', { type: 'button', className: 'icon', 'aria-label': `Move ${item.name.en} up`, disabled: i === 0, onclick: () => move(-1) }, '↑'),
      el('button', { type: 'button', className: 'icon', 'aria-label': `Move ${item.name.en} down`, disabled: i === count - 1, onclick: () => move(1) }, '↓'),
    ),
  );
}

function draw() {
  const extras = tab === 'extras';
  const service = tab as ServiceKey;
  const items = extras ? packs.doc.addOns : packs.doc.services[service];
  const missing = (p: Pkg) => [p.name, p.summary, ...p.features].some((x) => x.en && !x.sw);
  shell(
    'packages',
    el(
      'div',
      { className: 'head' },
      el('div', {}, el('h1', {}, 'Packages'), el('p', { className: 'mute' }, 'What you save here shows on the site within seconds.')),
      el('div', { className: 'btns' }, el('a', { className: 'btn quiet', href: '/packages', target: '_blank' }, 'See the page'), el('button', { type: 'button', className: 'btn quiet', onclick: packs.versions }, 'Earlier versions')),
    ),
    tabs('Kind of shoot', TABS.map(([k, name]) => [name, `#/packages/${k}`, k === tab])),
    items.length
      ? el(
          'ul',
          { className: 'cards' },
          ...items.map((item, i) => {
            const p = item as Pkg;
            return card(
              item,
              i,
              items.length,
              extras
                ? []
                : [
                    el(
                      'p',
                      { className: 'tags' },
                      p.featured && el('span', {}, 'Recommended'),
                      p.hidden && el('span', { className: 'off' }, 'Hidden'),
                      missing(p) && el('span', { className: 'off' }, 'Kiswahili missing'),
                    ),
                    el('p', { className: 'mute' }, p.summary.en),
                  ],
              () => (extras ? editExtra(item) : editPackage(service, p)),
              (by) => packs.quick((doc) => swap<Item>(extras ? doc.addOns : doc.services[service], i, by), 'Order saved'),
            );
          }),
        )
      : el('div', { className: 'empty' }, el('p', {}, extras ? 'No extras, so the weddings page leaves that list out.' : 'No packages here, so the site leaves this price list out.')),
    el('button', { type: 'button', className: 'btn', onclick: () => (extras ? editExtra() : editPackage(service)) }, extras ? 'Add an extra' : 'Add a package'),
  );
}

export async function packagesView(id: string) {
  tab = TABS.find(([k]) => k === id)?.[0] ?? 'weddings';
  await packs.load();
  draw();
}
