import en, { type Dict } from './en';
import sw from './sw';

export type Lang = 'en' | 'sw';
export const langs: Lang[] = ['en', 'sw'];
const dicts: Record<Lang, Dict> = { en, sw };

export const t = (lang: Lang): Dict => dicts[lang];

/** '/weddings' -> '/sw/weddings' for Swahili */
export const href = (path: string, lang: Lang) => {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (lang === 'en') return clean;
  return clean === '/' ? '/sw/' : `/sw${clean}`;
};

/** Strip the language prefix from a URL path */
export const basePath = (pathname: string) => {
  const p = pathname.replace(/^\/sw(?=\/|$)/, '') || '/';
  return p.length > 1 ? p.replace(/\/$/, '') : p;
};

export const pick = <T,>(v: { en: T; sw: T }, lang: Lang): T => v[lang];
