/** Loads the packages and photos before a page is drawn. Type-checked with the worker, because it runs there. */
import { env } from 'cloudflare:workers';
import { buildContent, type Content } from './data/content';
import { readDocs } from '../worker/content';
import type { Env } from '../worker/lib';

type Context = { isPrerendered: boolean; locals: { content: Content } };
export async function onRequest(ctx: Context, next: () => Promise<Response>) {
  if (!ctx.isPrerendered) ctx.locals.content = buildContent(await readDocs(env as unknown as Env));
  return next();
}
