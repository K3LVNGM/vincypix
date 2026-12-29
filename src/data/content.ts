/** What the pages show: the packages and photos saved in /admin, or the starting ones in this folder. */
import { startingPackages, type L, type PackagesDoc, type Pkg, type ServiceKey } from './packages';
import { spotSize, SPOTS, startingFile, startingPhotos, type Category, type PhotosDoc, type SitePhoto, type SpotKey } from './photos';

export type Docs = { packages?: PackagesDoc; photos?: PhotosDoc };
export type Content = ReturnType<typeof buildContent>;

/** Kiswahili that has not been filled in yet falls back to English. */
const both = (v: L): L => ({ en: v.en, sw: v.sw || v.en });
const filled = (v?: L) => (v?.en ? both(v) : undefined);

export function buildContent(docs: Docs) {
  const packs = docs.packages ?? startingPackages;
  const lib = docs.photos ?? startingPhotos;

  const ready = (p: Pkg): Pkg => ({ ...p, name: both(p.name), summary: both(p.summary), unit: filled(p.unit), features: p.features.map(both) });
  const packages = Object.fromEntries(
    Object.entries(packs.services).map(([k, list]) => [k, list.filter((p) => !p.hidden).map(ready)]),
  ) as Record<ServiceKey, Pkg[]>;

  const visible = lib.photos
    .filter((p) => !p.hidden)
    .map((p): SitePhoto => ({ ...p, title: both(p.title), place: filled(p.place), ...startingFile(p.id) }))
    .filter((p) => p.src?.length);
  const byId = new Map(visible.map((p) => [p.id, p]));
  const catOf = new Map([...startingPhotos.photos, ...lib.photos].map((p) => [p.id, p.cat]));

  /** The photos for one spot. A missing one is filled by the same kind of photo, then by any other. */
  const spot = (key: SpotKey): SitePhoto[] => {
    const s: { start: string[]; cat?: Category; cutout?: boolean } = SPOTS[key];
    const chosen = lib.spots[key];
    const own = s.cat === 'vincy';
    // An empty choice counts for photos of Vincy. Elsewhere it would leave a hole, so the start shows.
    const want = chosen && (chosen.length || own) ? chosen : s.start;
    if (own) return want.flatMap((id) => byId.get(id) ?? []);
    const used = new Set(want);
    const spare = visible.filter((p) => p.cat !== 'vincy' && !used.has(p.id));
    const take = (cat?: Category) => {
      const i = spare.findIndex((p) => !cat || p.cat === cat);
      return i < 0 ? undefined : spare.splice(i, 1)[0];
    };
    const out = want.flatMap((id) => byId.get(id) ?? take(catOf.get(id) ?? s.cat) ?? take(s.cat) ?? take() ?? []);
    // Places with a fixed number of pictures repeat the few there are.
    const size = spotSize(key);
    if (['cards', 'day', 'stacks', 'work'].includes(key)) for (let i = 0; out.length && out.length < size; i++) out.push(out[i]);
    return out.slice(0, size);
  };

  return {
    packages,
    addOns: packs.addOns.map((a) => ({ ...a, name: both(a.name) })),
    photos: visible.filter((p) => p.cat !== 'vincy'),
    spot,
  };
}

export const hasSample = (list: SitePhoto[]) => list.some((p) => p.sample);
/** The lowest price of a service, or 0 when every price is on request. */
export const lowest = (list: Pkg[]) => {
  const prices = list.map((p) => p.tzs).filter(Boolean);
  return prices.length ? Math.min(...prices) : 0;
};
