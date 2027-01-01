# VincyPix — photography website

Portfolio and booking site for **Vincy**, photographer in Arusha, Tanzania.
English + Kiswahili, exact prices in TZS and USD, enquiry form saved to Cloudflare D1.

Built with Astro on one Cloudflare Worker. The Worker draws the public pages, so a change made in `/admin` shows within seconds:

- `/admin`: Vincy's dashboard for packages, prices, site photos and client galleries
- `/g/<name>`: private client galleries (PIN, albums, favourites, ZIP download, closing date)
- Both install as apps: `worker/apps.ts` names them, `public/app-sw.js` opens them without internet, `scripts/icons.mjs` draws the icons
- `/media/<id>/<width>`: photos added to the public pages in `/admin`
- `/api/enquiry`: enquiry form, saved to D1

All uploaded photos live in the private R2 bucket `vincypix-galleries`. Uploads stop at 9.5 GB
(`STORAGE_LIMIT_BYTES` in `wrangler.jsonc`) to stay inside R2's free 10 GB.

## Edit the content

**In `/admin`, by Vincy:**

| What | Where |
|---|---|
| Packages, prices and wedding extras, in English and Kiswahili | Packages |
| Photos: add, title, place, crop point, order, hide | Photos > All photos |
| Which photo shows at each place on the site | Photos > Where they show |
| Client galleries | Galleries |
| Staff accounts | Team |

Every save is kept as a version (the last 30), and "Earlier versions" puts one back.
Until the first save, the site shows the starting content in `src/data/packages.ts` and `src/data/photos.ts`.
After a save, D1 (table `content`) decides, and changes to those two files no longer show.

**In the code:**

| What | File |
|---|---|
| Phone, WhatsApp, email, address, socials | `src/data/site.ts` |
| All English text | `src/i18n/en.ts` |
| All Kiswahili text | `src/i18n/sw.ts` |
| Client reviews | `src/data/reviews.ts` (samples are marked `sample: true` and labelled on the site; the section is hidden while the list is empty) |
| Places on the site that show chosen photos | `SPOTS` in `src/data/photos.ts` |

What is still missing stays hidden instead of showing a made-up value:

- **Contacts:** an empty phone, WhatsApp, email or social link in `site.ts` is not shown anywhere.
- **Photos:** the starting ones are sample images from MotionSites and are labelled as samples. Once Vincy has added his own,
  `/admin` offers to hide all samples at once, and his photos fill their places.
  `scripts/photos.mjs` makes the web sizes of the starting photos before each build.
- **Look:** every page is a stack of rounded panels (`.panel`, `.panel.dark`, `.panel.accent` in `src/styles/global.css`).
  The colours are the variables at the top of that file.

## Run locally

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run preview        # builds and runs the site + API at http://localhost:8787
```

`npm run check` type-checks the site and the Worker.

## Deploy to Cloudflare

The D1 database `vincypix-db` already exists (its id is in `wrangler.jsonc`). Tables come from `migrations/`, applied on each publish.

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

Also set `PUBLIC_TURNSTILE_SITE_KEY` as a build variable (without it the spam check is not shown),
and change `NOTIFY_EMAIL` in `wrangler.jsonc` to Vincy's inbox.

## Staff accounts

There is no public sign-up. The first owner needs an invite made by hand: put the base64url SHA-256 of a random token in the
`invites` table with role `owner`, then open `/admin#invite=<token>`. The owner opens **Team > Invite someone** in `/admin` and sends the link (works once, 7 days).
If the owner forgets their password, make the same kind of invite with the owner's `user_id`.

Read enquiries:

```bash
npx wrangler d1 execute vincypix-db --remote --command "SELECT * FROM enquiries ORDER BY id DESC LIMIT 20"
```

When a domain is bought: add it in the Worker's *Domains & Routes*, then set `SITE_URL` (build env) and update `public/robots.txt`.
