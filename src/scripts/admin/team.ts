/** Who can sign in. */
import { api, el } from '../dom';
import { cancel, confirmDelete, copy, explain, modal, now, shell, toast, type User } from './ui';

export async function teamView() {
  const { users } = await api<{ users: User[] }>('/api/admin/team');
  const owner = now.me?.role === 'owner';
  const makeLink = async (user?: User) => {
    try {
      const { token } = await api('/api/admin/team', 'POST', user ? { user: user.id } : {});
      const url = `${location.origin}/admin#invite=${token}`;
      modal(
        user ? `Password link for ${user.name}` : 'Invite link',
        el('p', {}, user ? 'Send this to them so they can choose a new password.' : 'Send this to the person you want to add. They choose their own password.'),
        el('p', { className: 'link' }, url),
        el('p', { className: 'mute' }, 'Works once, for 7 days.'),
        el('div', { className: 'btns' }, el('button', { className: 'btn', type: 'button', onclick: () => copy(url, 'Link copied') }, 'Copy link'), cancel()),
      );
    } catch (err) {
      toast(explain(err));
    }
  };
  shell(
    'team',
    el('div', { className: 'head' }, el('h1', {}, 'Team'), owner ? el('button', { className: 'btn', type: 'button', onclick: () => makeLink() }, 'Invite someone') : null),
    el(
      'ul',
      { className: 'people' },
      ...users.map((u) =>
        el(
          'li',
          {},
          el('div', {}, el('b', {}, u.name), el('p', { className: 'mute' }, `${u.email}, ${u.role === 'owner' ? 'owner' : 'can edit the site and galleries'}`)),
          owner && u.id !== now.me!.id
            ? el(
                'div',
                { className: 'btns' },
                el('button', { className: 'btn quiet', type: 'button', onclick: () => makeLink(u) }, 'New password link'),
                el(
                  'button',
                  {
                    className: 'btn quiet',
                    type: 'button',
                    onclick: () =>
                      confirmDelete(`Remove ${u.name}?`, 'They will be signed out and can’t sign in again. Galleries and the site stay as they are.', 'Remove', async () => {
                        await api(`/api/admin/team/${u.id}`, 'DELETE');
                        await teamView();
                      }),
                  },
                  'Remove',
                ),
              )
            : null,
        ),
      ),
    ),
  );
}
