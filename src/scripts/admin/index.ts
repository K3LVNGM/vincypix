/** Staff dashboard: sign-in and which page to show. */
import { startWorker } from '../install';
import { api, ApiError, el } from '../dom';
import { galleryView, listView } from './galleries';
import { packagesView } from './packages';
import { photosView } from './photos';
import { acceptInvite, signIn } from './sign-in';
import { teamView } from './team';
import { door, explain, now, shell, type User } from './ui';

let shown = '';
async function route() {
  if (!now.me) return;
  document.querySelectorAll('dialog').forEach((d) => d.close());
  const [, area = '', id = ''] = location.hash.split('/');
  try {
    if (area === 'g' && id) await galleryView(id);
    else if (area === 'photos') await photosView(id);
    else if (area === 'packages') await packagesView(id);
    else if (area === 'team') await teamView();
    else await listView();
    // Moving between the tabs of one area keeps the place on the page.
    if (shown !== area + (area === 'g' ? id : '')) scrollTo(0, 0);
    shown = area + (area === 'g' ? id : '');
  } catch (err) {
    if (err instanceof ApiError && err.code === 'signed_out') {
      now.me = null;
      signIn(start);
    } else {
      const gone = err instanceof ApiError && err.code === 'not_found';
      if (!(err instanceof ApiError)) console.error(err);
      shell(
        'galleries',
        el('h1', {}, gone ? 'This gallery doesn’t exist' : 'This page didn’t load'),
        el('p', { className: 'lead' }, gone ? 'It may have been deleted.' : explain(err)),
        el('p', {}, el('a', { href: '#/', className: 'btn' }, 'All galleries')),
      );
    }
  }
}
async function start(): Promise<void> {
  const invite = new URLSearchParams(location.hash.slice(1)).get('invite');
  if (invite) return acceptInvite(invite, start);
  try {
    now.me = (await api<{ user: User }>('/api/admin/me')).user;
    await route();
  } catch (err) {
    if (err instanceof ApiError && err.code === 'signed_out') signIn(start);
    else door(el('h1', {}, 'Vincy’s dashboard'), el('p', { className: 'lead' }, explain(err)), el('button', { className: 'btn', type: 'button', onclick: start }, 'Try again'));
  }
}
addEventListener('signout', async () => {
  await api('/api/admin/logout', 'POST', {}).catch(() => {});
  now.me = null;
  signIn(start);
});
addEventListener('hashchange', () => (location.hash.startsWith('#invite=') ? start() : route()));
start();
startWorker('/admin');
