/** Signing in, and choosing a password from an invite link. */
import { api, el } from '../dom';
import { door, explain, field, form } from './ui';

/** The real password never leaves this device: only a key stretched from it is sent. */
async function stretch(email: string, password: string) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const out = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt: enc.encode(`vincypix:${email.trim().toLowerCase()}`) },
    base,
    256,
  );
  return [...new Uint8Array(out)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function signIn(start: () => Promise<void>) {
  door(
    el('h1', {}, 'Vincy’s dashboard'),
    form(
      'Sign in',
      [
        field('Email', el('input', { name: 'email', type: 'email', required: true, autocomplete: 'username' })),
        field('Password', el('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password' })),
      ],
      async (d) => {
        await api('/api/admin/login', 'POST', { email: d.email, key: await stretch(d.email, d.password) });
        await start();
      },
    ),
  );
}

export async function acceptInvite(token: string, start: () => Promise<void>) {
  try {
    const inv = await api<{ reset: boolean; email: string | null; name: string | null }>('/api/admin/invite', 'POST', { token });
    door(
      el('h1', {}, inv.reset ? 'Choose a new password' : 'Create your sign-in'),
      form(
        inv.reset ? 'Save password' : 'Create sign-in',
        [
          inv.reset ? null : field('Your name', el('input', { name: 'name', required: true, autocomplete: 'name' })),
          field('Email', el('input', { name: 'email', type: 'email', required: true, autocomplete: 'username', value: inv.email || '', readOnly: inv.reset })),
          field(
            'Password',
            el('input', { name: 'password', type: 'password', required: true, minLength: 10, autocomplete: 'new-password' }),
            'At least 10 characters. Three or four random words work well.',
          ),
        ],
        async (d) => {
          await api('/api/admin/invite', 'POST', { token, name: d.name, email: d.email, key: await stretch(d.email, d.password) });
          history.replaceState(null, '', '/admin');
          await start();
        },
      ),
    );
  } catch (err) {
    door(el('h1', {}, 'This link doesn’t work'), el('p', { className: 'lead' }, explain(err)), el('p', {}, el('a', { href: '/admin', className: 'btn' }, 'Go to sign in')));
  }
}
