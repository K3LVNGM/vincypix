# VincyPix — photography website

Portfolio and booking site for **Vincy**, photographer in Arusha, Tanzania.
English + Kiswahili, exact prices in TZS and USD, enquiry form saved to Cloudflare D1.

Built with Astro (static pages) + one Cloudflare Worker (`/api/enquiry`). Motion uses GSAP + Lenis,
with ideas and placeholder media remixed from free MotionSites designs (Tana Camps, Nature Portfolio, Orvante).

## Edit the content

| What | File |
|---|---|
| Phone, WhatsApp, email, address, socials, stats | `src/data/site.ts` |
| **Packages & prices** | `src/data/packages.ts` |
| Portfolio photos (title, place, category) | `src/data/photos.ts` + files in `src/assets/photos/` |
| All English text | `src/i18n/en.ts` |
| All Kiswahili text | `src/i18n/sw.ts` |

Placeholder photos are sample images from MotionSites. Replace them with Vincy's own work:
drop the files in `src/assets/photos/` and update `src/data/photos.ts` (and the file names used in `src/views/*`).

## Run locally

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run preview        # builds and runs the site + API at http://localhost:8787
```

`npm run dev` runs the Astro dev server (pages only, no API).

## Deploy to Cloudflare

The D1 database `vincypix-db` already exists (its id is in `wrangler.jsonc`) with the `enquiries` table.

**Publishing happens automatically when a pull request is merged into `main`**
(GitHub Actions, `.github/workflows/deploy.yml`). Pull requests only build, to check nothing is broken.

One-time setup in GitHub → repo **Settings → Secrets and variables → Actions**:

| Type | Name | Value |
|---|---|---|
| Secret | `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → *Edit Cloudflare Workers* template, plus **D1: Edit** permission |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | `3c0598430a7aff0e8058c832c74050e3` |
| Variable | `PUBLIC_TURNSTILE_SITE_KEY` | Turnstile site key (optional until you create one) |
| Variable | `SITE_URL` | e.g. `https://vincypix.<your-subdomain>.workers.dev`, later your domain |

Manual deploy from a computer is still possible: `npx wrangler login && npm run deploy`.

Then set the secrets:

```bash
npx wrangler secret put TURNSTILE_SECRET   # from Cloudflare dashboard → Turnstile → add site
npx wrangler secret put RESEND_API_KEY     # optional: emails Vincy + auto-reply to client
```

Also set `PUBLIC_TURNSTILE_SITE_KEY` as a build variable (the code falls back to Cloudflare's test key),
and change `NOTIFY_EMAIL` in `wrangler.jsonc` to Vincy's inbox.

Read enquiries:

```bash
npx wrangler d1 execute vincypix-db --remote --command "SELECT * FROM enquiries ORDER BY id DESC LIMIT 20"
```

When a domain is bought: add it in the Worker's *Domains & Routes*, then set `SITE_URL` (build env) and update `public/robots.txt`.
