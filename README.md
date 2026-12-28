# VincyPix — photography website

Portfolio and booking site for **Vincy**, photographer in Arusha, Tanzania.
English + Kiswahili, exact prices in TZS and USD, enquiry form saved to Cloudflare D1.

Built with Astro (static pages) and one Cloudflare Worker:

- `/api/enquiry`: enquiry form, saved to D1
- `/admin`: staff dashboard for client galleries
- `/g/<name>`: private client galleries (PIN, ZIP download, closing date)

Gallery photos live in the private R2 bucket `vincypix-galleries`. Uploads stop at 9.5 GB
(`STORAGE_LIMIT_BYTES` in `wrangler.jsonc`) to stay inside R2's free 10 GB.

## Edit the content

| What | File |
|---|---|
| Phone, WhatsApp, email, address, socials | `src/data/site.ts` |
| **Packages & prices** | `src/data/packages.ts` |
| Portfolio photos (title, place, category) | `src/data/photos.ts` + files in `src/assets/photos/` |
| All English text | `src/i18n/en.ts` |
| All Kiswahili text | `src/i18n/sw.ts` |
| Client reviews | `src/data/reviews.ts` (samples are marked `sample: true` and labelled on the site; the section is hidden while the list is empty) |
| Photos of Vincy (cut-out for the home page opening, portrait, at work) | `vincy` at the end of `src/data/photos.ts` |

The table above is the whole content of the site. What is still missing stays hidden instead of showing a made-up value:

- **Contacts:** an empty phone, WhatsApp, email or social link in `site.ts` is not shown anywhere.
- **Photos:** the current ones are sample images from MotionSites and are labelled as samples. To add a real photo, drop the
  file in `src/assets/photos/`, list it in `photos.ts` and give it a `place`; its "sample" label then disappears.
  File names are also used in `src/views/*`, in `src/components/SafariDay.astro` (five landscape photos, one per hour)
  and in `src/components/BigName.astro` (the prints floating behind the name).
  The slider on the home page uses the `slides` list in `src/views/Home.astro`.
- **Look:** every page is a stack of rounded panels (`.panel`, `.panel.dark`, `.panel.accent` in `src/styles/global.css`).
  The colours are the variables at the top of that file.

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

Also set `PUBLIC_TURNSTILE_SITE_KEY` as a build variable (without it the spam check is not shown),
and change `NOTIFY_EMAIL` in `wrangler.jsonc` to Vincy's inbox.

## Staff accounts

There is no public sign-up. The owner opens **Team > Invite someone** in `/admin` and sends the link (works once, 7 days).
If the owner forgets their password, add a reset invite by hand: put the base64url SHA-256 of a random token in the
`invites` table with the owner's `user_id`, then open `/admin#invite=<token>`.

Read enquiries:

```bash
npx wrangler d1 execute vincypix-db --remote --command "SELECT * FROM enquiries ORDER BY id DESC LIMIT 20"
```

When a domain is bought: add it in the Worker's *Domains & Routes*, then set `SITE_URL` (build env) and update `public/robots.txt`.
