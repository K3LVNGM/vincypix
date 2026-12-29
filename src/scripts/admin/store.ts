/** The site's packages and photos: loading, saving, and going back to an earlier version. */
import type { PackagesDoc } from '../../data/packages';
import type { PhotosDoc } from '../../data/photos';
import { api, el, niceDate } from '../dom';
import { cancel, explain, form, modal, toast } from './ui';

type Docs = { packages: PackagesDoc; photos: PhotosDoc };
type Held<K extends keyof Docs> = { version: number; doc: Docs[K] };

export function store<K extends keyof Docs>(key: K, view: () => unknown) {
  const url = `/api/admin/content/${key}`;
  let held: Held<K>;
  let queue: Promise<unknown> = Promise.resolve();

  /** Changes a copy and saves it. Saves wait for each other, so quick taps are never lost. */
  const save = (change: (doc: Docs[K]) => void, done = 'Saved. It’s live on the site.') => {
    const run = async () => {
      const doc = structuredClone(held.doc);
      change(doc);
      try {
        held = await api<Held<K>>(url, 'PUT', { version: held.version, doc });
      } catch (err) {
        if ((err as { code?: string }).code === 'changed') {
          held = await api<Held<K>>(url);
          view();
        }
        throw err;
      }
      view();
      toast(done);
    };
    const next = queue.then(run, run);
    queue = next.catch(() => {});
    return next;
  };

  return {
    load: async () => (held = await api<Held<K>>(url)),
    get doc() {
      return held.doc;
    },
    save,
    /** For buttons outside a form: the problem shows in a short message. */
    quick: (change: (doc: Docs[K]) => void, done?: string) => void save(change, done).catch((err) => toast(explain(err))),
    versions: async () => {
      type Version = { version: number; saved_at: number; saved_by: string };
      let versions: Version[];
      try {
        ({ versions } = await api<{ versions: Version[] }>(`${url}/versions`));
      } catch (err) {
        return toast(explain(err));
      }
      const when = (s: number) => {
        const d = new Date(s * 1000);
        const two = (n: number) => String(n).padStart(2, '0');
        return `${niceDate(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`)}, ${two(d.getHours())}:${two(d.getMinutes())}`;
      };
      const row = (n: number, title: string, by: string) =>
        el('label', { className: 'pick' }, el('input', { type: 'radio', name: 'restore', value: String(n), required: true }), el('span', {}, el('b', {}, title), el('small', {}, by)));
      const older = versions.slice(1);
      const d = modal(
        'Earlier versions',
        el('p', {}, versions.length ? 'Pick one to put it back on the site. The version you have now stays in this list.' : 'Nothing has been changed yet, so there is nothing to go back to.'),
        ...(versions.length
          ? [
              form(
                'Put this version back',
                [el('div', { className: 'picks' }, ...older.map((v) => row(v.version, when(v.saved_at), `Saved by ${v.saved_by}`)), row(0, 'The start', `What the site had before ${key} were edited here`))],
                async (f) => {
                  held = await api<Held<K>>(`${url}/restore`, 'POST', { version: held.version, restore: Number(f.restore) });
                  d.close();
                  view();
                  toast('The earlier version is back on the site');
                },
                cancel(),
              ),
            ]
          : [el('div', { className: 'btns' }, cancel('Close'))]),
      );
    },
  };
}
