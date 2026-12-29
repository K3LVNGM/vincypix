/** Packages and photos of the public site: reading them for the pages, and saving them from /admin. */
import { startingPackages, SERVICES, type AddOn, type L, type PackagesDoc, type Pkg, type ServiceKey } from '../src/data/packages';
import { SPOTS, startingFile, startingPhotos, type Category, type PhotosDoc, type SitePhoto, type SpotKey } from '../src/data/photos';
import type { Docs } from '../src/data/content';
import { body, HttpError, json, limitBytes, now, randomId, str, type Env } from './lib';

type Key = 'packages' | 'photos';
const KEYS: Key[] = ['packages', 'photos'];
const KEEP = 30; // earlier versions kept of each
const starting = { packages: startingPackages, photos: startingPhotos };

/* ---------- for the pages ---------- */
// One read serves every visitor of this server for a few seconds.
const FRESH = 5_000;
let held: { at: number; docs: Promise<Docs & { stamp: string }> } | undefined;
export function readDocs(env: Env) {
  if (held && Date.now() - held.at < FRESH) return held.docs;
  const docs = env.DB.prepare('SELECT key, MAX(version) AS version, data FROM content GROUP BY key ORDER BY key')
    .all<{ key: Key; version: number; data: string }>()
    .then(({ results }) => ({
      ...(Object.fromEntries(results.map((r) => [r.key, JSON.parse(r.data)])) as Docs),
      stamp: results.map((r) => `${r.key}${r.version}`).join(),
    }));
  const mine = { at: Date.now(), docs };
  held = mine;
  docs.catch(() => held === mine && (held = undefined));
  return docs;
}

export const mediaKey = (id: string, width: number | string) => `site/${id}/${width}`;
/** Photos uploaded for the public site. An address never changes its picture, so browsers may keep it. */
export async function serveMedia(env: Env, id: string, width: string) {
  if (!/^[\w-]{22}$/.test(id) || !/^\d{2,4}$/.test(width)) return new Response('Not found', { status: 404 });
  const obj = await env.PHOTOS.get(mediaKey(id, width));
  if (!obj) return new Response('Not found', { status: 404 });
  return new Response(obj.body, {
    headers: {
      'content-type': obj.httpMetadata?.contentType || 'image/jpeg',
      'content-length': String(obj.size),
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}

/* ---------- checking what staff send ---------- */
type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown, max: number): unknown[] => {
  if (!Array.isArray(v)) return [];
  if (v.length > max) throw new HttpError(422, 'too_long');
  return v;
};
const both = (v: unknown, max: number): L => ({ en: str(obj(v).en, max), sw: str(obj(v).sw, max) });
const need = (v: L, code: string) => {
  // One language is enough: English also stands in for missing Kiswahili on the site.
  if (!v.en) v.en = v.sw;
  if (!v.en) throw new HttpError(422, code);
  return v;
};
const price = (v: unknown) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 1e10) throw new HttpError(422, 'price');
  return n;
};
const itemId = (v: unknown, seen: Set<string>) => {
  const given = str(v, 60);
  const id = /^[\w-]{1,60}$/.test(given) && !seen.has(given) ? given : randomId(8);
  seen.add(id);
  return id;
};

function checkPackages(raw: Raw): PackagesDoc {
  const seen = new Set<string>();
  const pack = (v: unknown): Pkg => {
    const p = obj(v);
    const unit = both(p.unit, 120);
    if (!unit.en) unit.en = unit.sw;
    return {
      id: itemId(p.id, seen),
      name: need(both(p.name, 80), 'package_name'),
      tzs: price(p.tzs),
      usd: price(p.usd),
      ...(unit.en && { unit }),
      ...(p.featured === true && { featured: true }),
      ...(p.hidden === true && { hidden: true }),
      summary: both(p.summary, 300),
      features: list(p.features, 20)
        .map((f) => both(f, 200))
        .filter((f) => f.en || f.sw)
        .map((f) => ({ en: f.en || f.sw, sw: f.sw })),
    };
  };
  const services = obj(raw.services);
  return {
    services: Object.fromEntries(SERVICES.map((k) => [k, list(services[k], 12).map(pack)])) as Record<ServiceKey, Pkg[]>,
    addOns: list(raw.addOns, 20).map((v): AddOn => {
      const a = obj(v);
      return { id: itemId(a.id, seen), name: need(both(a.name, 120), 'addon_name'), tzs: price(a.tzs), usd: price(a.usd) };
    }),
  };
}

type FileRow = { id: string; width: number; height: number; sizes: string };
async function checkPhotos(env: Env, raw: Raw): Promise<PhotosDoc> {
  const cats: Category[] = [...SERVICES, 'vincy'];
  const uploads = new Map(
    (await env.DB.prepare(`SELECT id, width, height, sizes FROM site_photos WHERE status = 'ready'`).all<FileRow>()).results.map((r) => [r.id, r]),
  );
  const ids = new Set<string>();
  const photos = list(raw.photos, 400).map((v): SitePhoto => {
    const p = obj(v);
    const id = str(p.id, 60);
    const up = uploads.get(id);
    // Sizes and addresses always come from our own records, never from the request.
    const file = up
      ? { w: up.width, h: up.height, src: (JSON.parse(up.sizes) as [number, number][]).map(([w]): [number, string] => [w, `/media/${id}/${w}`]) }
      : startingFile(id);
    if (!file) throw new HttpError(409, 'photo_gone');
    if (ids.has(id) || !cats.includes(p.cat as Category)) throw new HttpError(422, 'photo');
    ids.add(id);
    const place = both(p.place, 80);
    if (!place.en) place.en = place.sw;
    const focus = list(p.focus, 2).map((n) => Math.round(Number(n)));
    return {
      id,
      cat: p.cat as Category,
      title: need(both(p.title, 100), 'photo_title'),
      ...(place.en && { place }),
      ...(p.sample === true && { sample: true }),
      ...(p.hidden === true && { hidden: true }),
      ...(p.cutout === true && { cutout: true }),
      ...(focus.length === 2 && focus.every((n) => n >= 0 && n <= 100) && { focus: focus as [number, number] }),
      ...file,
    };
  });
  const sent = obj(raw.spots);
  const spots: PhotosDoc['spots'] = {};
  for (const k of Object.keys(SPOTS) as SpotKey[]) {
    if (!Array.isArray(sent[k])) continue;
    spots[k] = list(sent[k], 20).map((id) => str(id, 60)).filter((id) => /^[\w.-]+$/.test(id));
  }
  return { photos, spots };
}

/* ---------- for the dashboard ---------- */
type Row = { version: number; data: string; saved_at: number; saved_by: string };
const live = (env: Env, key: Key) =>
  env.DB.prepare('SELECT version, data, saved_at, saved_by FROM content WHERE key = ?1 ORDER BY version DESC LIMIT 1').bind(key).first<Row>();

async function save(env: Env, key: Key, doc: PackagesDoc | PhotosDoc, seen: number, by: string) {
  const data = JSON.stringify(doc);
  if (data.length > 900_000) throw new HttpError(413, 'too_large');
  // Saves only on top of the version that was on screen, so two people cannot overwrite each other.
  const row = await env.DB.prepare(
    `INSERT INTO content (key, version, data, saved_at, saved_by)
     SELECT ?1, ?2 + 1, ?3, ?4, ?5 WHERE COALESCE((SELECT MAX(version) FROM content WHERE key = ?1), 0) = ?2
     RETURNING version`,
  )
    .bind(key, seen, data, now(), by)
    .first<{ version: number }>();
  if (!row) throw new HttpError(409, 'changed');
  await env.DB.prepare('DELETE FROM content WHERE key = ?1 AND version <= ?2').bind(key, row.version - KEEP).run();
  held = undefined;
  return json({ version: row.version, doc });
}

export async function content(request: Request, env: Env, by: string, name?: string, sub?: string) {
  const key = KEYS.find((k) => k === name);
  if (!key) throw new HttpError(404, 'not_found');
  if (request.method === 'GET' && !sub) {
    const row = await live(env, key);
    return json({ version: row?.version ?? 0, doc: row ? JSON.parse(row.data) : starting[key], saved_at: row?.saved_at, saved_by: row?.saved_by });
  }
  if (request.method === 'GET' && sub === 'versions') {
    const { results } = await env.DB.prepare('SELECT version, saved_at, saved_by FROM content WHERE key = ?1 ORDER BY version DESC').bind(key).all();
    return json({ versions: results });
  }
  const b = await body(request, 900_000);
  const seen = Number(b.version);
  if (!Number.isInteger(seen) || seen < 0) throw new HttpError(400, 'body');
  if (request.method === 'PUT' && !sub) {
    const doc = key === 'packages' ? checkPackages(obj(b.doc)) : await checkPhotos(env, obj(b.doc));
    return save(env, key, doc, seen, by);
  }
  if (request.method === 'POST' && sub === 'restore') {
    const want = Number(b.restore);
    const row = want === 0 ? null : await env.DB.prepare('SELECT data FROM content WHERE key = ?1 AND version = ?2').bind(key, want).first<{ data: string }>();
    if (want !== 0 && !row) throw new HttpError(404, 'not_found');
    return save(env, key, row ? JSON.parse(row.data) : starting[key], seen, by);
  }
  throw new HttpError(405, 'method');
}

const MIMES = ['image/jpeg', 'image/webp', 'image/png'];
/** Uploading a photo for the site: announce it, send each size, then mark it ready. */
export async function sitePhotos(request: Request, env: Env, id?: string, sub?: string) {
  if (request.method === 'POST' && !id) {
    const b = await body(request);
    const int = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) > 0 && (v as number) <= max ? (v as number) : 0);
    const sizes = list(b.sizes, 4).map((s) => (Array.isArray(s) ? [int(s[0], 4000), int(s[1], 15_000_000)] : [0, 0]));
    const [w, h] = [int(b.width, 60_000), int(b.height, 60_000)];
    if (!w || !h || !sizes.length || sizes.some(([a, n]) => a < 10 || !n) || !MIMES.includes(b.mime as string)) throw new HttpError(422, 'photo');
    const total = sizes.reduce((n, s) => n + s[1], 0);
    const pid = randomId();
    const row = await env.DB.prepare(
      `INSERT INTO site_photos (id, mime, width, height, sizes, bytes, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE (SELECT bytes FROM storage WHERE id = 1) + ?6 <= ?8 RETURNING id`,
    )
      .bind(pid, b.mime as string, w, h, JSON.stringify(sizes), total, now(), limitBytes(env))
      .first();
    if (!row) throw new HttpError(507, 'storage_full');
    return json({ id: pid }, 201);
  }
  const p = await env.DB.prepare('SELECT mime, sizes, status FROM site_photos WHERE id = ?1').bind(id ?? '').first<{ mime: string; sizes: string; status: string }>();
  if (!p || !id) throw new HttpError(404, 'not_found');
  const sizes = JSON.parse(p.sizes) as [number, number][];
  if (p.status !== 'pending') throw new HttpError(409, 'already_uploaded');
  if (request.method === 'PUT') {
    const size = sizes.find(([w]) => String(w) === sub);
    if (!size || Number(request.headers.get('content-length')) !== size[1] || !request.body) throw new HttpError(400, 'size');
    await env.PHOTOS.put(mediaKey(id, size[0]), request.body, { httpMetadata: { contentType: p.mime } });
    return json({ ok: true });
  }
  if (request.method === 'POST' && sub === 'ready') {
    const heads = await Promise.all(sizes.map(([w]) => env.PHOTOS.head(mediaKey(id, w))));
    if (heads.some((h, i) => h?.size !== sizes[i][1])) throw new HttpError(409, 'incomplete');
    await env.DB.prepare(`UPDATE site_photos SET status = 'ready' WHERE id = ?1`).bind(id).run();
    return json({ ok: true, sizes: sizes.map(([w]) => [w, `/media/${id}/${w}`]) });
  }
  throw new HttpError(405, 'method');
}

/** Deletes uploads that no saved version uses any more, once they are a day old. */
export async function cleanSitePhotos(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT id, sizes FROM site_photos s WHERE created_at < ?1
     AND NOT EXISTS (SELECT 1 FROM content WHERE key = 'photos' AND instr(data, '"' || s.id || '"') > 0) LIMIT 200`,
  )
    .bind(now() - 86400)
    .all<{ id: string; sizes: string }>();
  if (!results.length) return;
  await env.PHOTOS.delete(results.flatMap((r) => (JSON.parse(r.sizes) as [number, number][]).map(([w]) => mediaKey(r.id, w))));
  await env.DB.batch(results.map((r) => env.DB.prepare('DELETE FROM site_photos WHERE id = ?1').bind(r.id)));
}
