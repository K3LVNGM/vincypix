// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';

// Change SITE_URL once the custom domain is connected.
const SITE_URL = process.env.SITE_URL || 'https://vincypix.k3lvnsite.workers.dev';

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
  vite: { build: { assetsInlineLimit: 0 } },
});
