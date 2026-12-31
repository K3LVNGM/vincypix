/** Fills one gallery with the photos of the public site, to show what a client sees. It is a normal gallery, so it can be changed or deleted. */
import { SERVICES } from '../../data/packages';
import type { PhotosDoc } from '../../data/photos';
import { api, el } from '../dom';
import { uploadPhoto } from '../upload';
import { SERVICE_NAMES } from './packages';
import { explain, modal, now, toast } from './ui';

export const SAMPLE = 'Sample gallery';
const COVER = 'herd.webp';

export async function makeSample() {
  if (now.uploading) return;
  now.uploading = true;
  const bar = el('i');
  const line = el('p', { role: 'status' }, 'Getting the photos ready.');
  const d = modal('Making the sample gallery', el('div', { className: 'meter' }, bar), line);
  d.addEventListener('cancel', (e) => e.preventDefault());
  let id = '';
  let problem = '';
  try {
    const { doc } = await api<{ doc: PhotosDoc }>('/api/admin/content/photos');
    const photos = doc.photos.filter((p) => !p.hidden && p.cat !== 'vincy').slice(0, 40);
    // No PIN and no closing date, so it opens with one tap.
    ({ id } = await api<{ id: string }>('/api/admin/galleries', 'POST', { title: SAMPLE, cover_style: 'full' }));
    const kinds = SERVICES.filter((k) => photos.some((p) => p.cat === k));
    const { albums } = await api<{ albums: { id: string }[] }>(`/api/admin/galleries/${id}/albums`, 'PUT', { albums: kinds.map((k) => ({ name: SERVICE_NAMES[k] })) });
    let cover = '';
    for (const [i, p] of photos.entries()) {
      line.textContent = `Adding photo ${i + 1} of ${photos.length}. Keep this page open.`;
      const res = await fetch(p.src[p.src.length - 1][1]);
      if (!res.ok) throw new Error('server');
      const blob = await res.blob();
      const added = await uploadPhoto(id, new File([blob], `VP_${1001 + i}.webp`, { type: blob.type }), 'high', albums[kinds.indexOf(p.cat as (typeof kinds)[number])].id);
      if (!cover || p.id === COVER) cover = added;
      bar.style.width = `${((i + 1) / photos.length) * 100}%`;
    }
    if (cover) await api(`/api/admin/galleries/${id}/cover`, 'POST', { photo: cover });
  } catch (err) {
    problem = explain(err);
    // Half a sample shows nothing useful, so clear it away.
    if (id) await api(`/api/admin/galleries/${id}`, 'DELETE').catch(() => {});
  }
  now.uploading = false;
  d.close();
  if (problem) return toast(problem);
  location.hash = `#/g/${id}`;
  toast('The sample gallery is ready. Tap Preview to see it.');
}
