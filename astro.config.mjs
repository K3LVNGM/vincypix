// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Change SITE_URL once the custom domain is connected.
const SITE_URL = process.env.SITE_URL || 'https://vincypix.k3lvnsite.workers.dev';

export default defineConfig({
  site: SITE_URL,
  output: 'static',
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
