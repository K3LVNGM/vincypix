// @ts-check
import { readdirSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';

// Change SITE_URL once the custom domain is connected.
const SITE_URL = process.env.SITE_URL || 'https://vincypix.k3lvnsite.workers.dev';

// The addresses the Worker draws, such as '/about' and '/sw/about'. It keeps finished pages per build.
const pages = readdirSync('src/pages', { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.astro') && !/^(admin|g)\/|^404/.test(f))
  .map((f) => `/${f.replace(/(\/?index)?\.astro$/, '')}`);

export default defineConfig({
  site: SITE_URL,
  // Pages are drawn when they are opened, so what Vincy saves in /admin shows at once.
  // The private shells (/admin and /g) are fixed files.
  output: 'server',
  session: false,
  adapter: cloudflare({ imageService: 'passthrough' }),
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  integrations: [
    sitemap({
      i18n: { defaultLocale: 'en', locales: { en: 'en-TZ', sw: 'sw-TZ' } },
      filter: (page) => !/\/(admin|g)\/$/.test(page),
    }),
  ],
  // Keep scripts in files: the private pages only allow scripts served from this site.
  vite: {
    build: { assetsInlineLimit: 0 },
    define: { __PAGES__: JSON.stringify(pages), __BUILD__: JSON.stringify(Date.now().toString(36)) },
  },
});
