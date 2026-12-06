# VincyPix — Website Build Plan

Portfolio and booking website for **Vincy**, a photographer working in Tanzania.
Hosted on **Cloudflare**. Motion and layout ideas come from **free MotionSites resources**, mixed into one design.

---

## 1. Goals

1. Show Vincy's work so well that visitors want to book.
2. Make each service easy to understand: what you get, what it costs, how to book.
3. Turn visitors into enquiries (forms, WhatsApp, email).
4. Load fast in Tanzania and abroad (safari clients are mostly overseas).
5. Easy to update: new photos and packages without touching code.

### Services

| Service | Who it's for | Key selling point |
|---|---|---|
| **Weddings** (with packages) | Couples, local and destination | Full-day storytelling, albums, packages |
| **Wildlife shoots** — Serengeti & Kilimanjaro | Tourists, tour operators, lodges | Photographer who joins your safari or climb |
| **Corporate** | Companies, NGOs, conferences | Headshots, events, brand imagery |
| **Parties & private events** | Birthdays, engagements, private shoots | Fast turnaround, candid style |
| **Indoor studio** | Portraits, families, products, creators | Studio hire with or without Vincy |

---

## 2. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Astro 5** (static output) + TypeScript | Very fast pages, ships almost no JavaScript, great image handling |
| Styling | **Tailwind CSS 4** | Quick, consistent design tokens |
| Motion | **GSAP + ScrollTrigger** (free), **Lenis** smooth scroll, CSS view transitions | The "motion site" feel: reveals, parallax, pinned galleries |
| Lightbox | **PhotoSwipe 5** | Full-screen, swipe-friendly photo viewer |
| Content | Astro **Content Collections** (Markdown/JSON) | Galleries, packages, testimonials, blog as files |
| Images | **Cloudflare R2** bucket + Cloudflare Image transformations (or Astro build-time AVIF/WebP) | Originals stored once; responsive sizes served from the edge |
| Hosting | **Cloudflare Workers (static assets)** via Wrangler | Global CDN, free tier, custom domain |
| Forms backend | Cloudflare Worker route `/api/enquiry` | No extra server |
| Spam protection | **Cloudflare Turnstile** | Free, no annoying puzzles |
| Enquiry storage | **Cloudflare D1** | Keep a record of every lead |
| Email | **Resend** (already connected) or Cloudflare Email Service | Notify Vincy + auto-reply to client |
| Analytics | Cloudflare Web Analytics | Free, privacy-friendly |
| CI/CD | GitHub → Cloudflare (Workers Builds) | Every push to `main` deploys; PRs get preview URLs |

---

## 3. Sitemap

```
/                     Home
/portfolio            All work (filterable: Weddings · Wildlife · Corporate · Events · Studio)
/portfolio/[slug]     Single story / gallery (e.g. "Amani & Neema — Arusha")
/weddings             Wedding service + packages
/safari               Wildlife: Serengeti & Kilimanjaro expeditions
/corporate            Corporate photography
/events               Parties & private events
/studio               Indoor studio: hire, rates, gallery of the space
/packages             All packages and prices in one place (comparison)
/about                Vincy's story, gear, approach
/journal              Blog (behind-the-scenes, safari diaries, wedding tips) — SEO
/contact              Booking / enquiry form, WhatsApp, map
/client-area          (Phase 2) private galleries for clients
/404                  Animated 404
```

---

## 4. Design direction

**Mood:** cinematic, dark and warm — "golden hour on the savanna". Photos are the hero; the interface stays quiet.

- **Colours:** near-black `#0E0D0B`, warm ivory `#F3EDE3`, savanna gold `#C9A15B`, acacia green `#3F4A36` (accent), muted terracotta `#B86B4B` (sparingly).
- **Type:** a refined serif for headlines (e.g. *Cormorant Garamond* or *Fraunces*), a clean sans for body (*Inter* / *Manrope*). Large, editorial headline sizes.
- **Layout:** full-bleed images, generous whitespace, asymmetric editorial grids, horizontal scroll galleries.
- **Each service gets its own accent mood** while keeping the same system:
  - Weddings → soft, light, ivory/blush sections
  - Safari → dark, gold, dusty textures
  - Corporate → crisp, neutral, structured grid
  - Events → energetic, warmer, more movement
  - Studio → minimal, monochrome

### Motion language (used everywhere, kept consistent)

| Effect | Where | Tool |
|---|---|---|
| Video hero with slow text reveal | Home, Safari, Weddings | `<video>` + GSAP SplitText-style reveal |
| Image "curtain" reveal on scroll | All galleries | GSAP ScrollTrigger + clip-path |
| Parallax layers | Section breaks, safari pages | ScrollTrigger |
| Pinned horizontal scroll gallery | Home "Selected work", Safari | ScrollTrigger pin |
| Magnetic buttons + custom cursor ("View" on photos) | Desktop only | small vanilla JS |
| Smooth page transitions | Between pages | Astro View Transitions |
| Counters (weddings shot, safaris, years) | Stats strip | GSAP |
| Marquee of client logos / locations | Corporate, Home | CSS animation |

All motion respects `prefers-reduced-motion` and is disabled or simplified on low-end phones.

---

## 5. MotionSites free resources to mix

The account has **no MotionSites Studio plan or membership**, so the plan uses only **free** designs, sections and background videos. Each one is downloaded into `/public/assets` so the site doesn't depend on MotionSites servers. We take their layout and motion ideas, then restyle them to the VincyPix design system above.

### Free background videos (hero / section loops)

| Use | Background | Id |
|---|---|---|
| Home / Safari hero (adventure, vast landscape) | Misty Highlands — hiker above golden misty valleys | `34538345` |
| Kilimanjaro section (summit, above the clouds) | Cliff Sunrise — tree on cliff above clouds | `df5b9d17` |
| Weddings hero | Pink Meadow — misty flower field at sunrise | `9d6a6cde` |
| Corporate hero | Golden Skyscrapers — gold-lit glass towers | `85cbfc9e` |
| Studio / about mood | Floating Blossom — minimal, dark, luxe | `9971b8e4` |
| Events / parties | Lakeside Gathering — people relaxing by a lake | `288796f3` |

> Best practice: Vincy's **own** footage should replace these over time — a 10–15 s drone/safari clip makes the hero unmistakably his. The MotionSites loops are the launch placeholders.

### Free section designs to remix

| Section on VincyPix | MotionSites free section |
|---|---|
| Home "Selected work" grid / portfolio intro | `max-reed-portfolio` |
| About Vincy | `portfolio-about` (+ ideas from `axion-about`) |
| Service cards carousel | `animated-cards` |
| Stats strip (weddings, safaris, years) | `arceage-stats` |
| Testimonials | `radial-diagram` |
| Packages / pricing | `rocket-pricing` |
| FAQ + booking call-to-action | `faq-cta` |
| Final CTA band | `liquid-glass-cta` |
| Footer | `stark-minimal-footer` (or `heritage-grove` for an earthy feel) |
| 404 page | `404-planet` (re-themed as "lost on safari") |

Before building, I'll show the full free design library as cards so you can pick the base look for the home page.

---

## 6. Page-by-page content

### Home
1. **Hero** — full-screen video loop, headline: *"Stories in light — from the Serengeti to your wedding day."* Two buttons: *View Portfolio* · *Book a Shoot*.
2. **Intro line** — one sentence about Vincy + signature.
3. **Services** — 5 animated cards (Weddings, Safari, Corporate, Events, Studio) with hover video/photo.
4. **Selected work** — pinned horizontal scroll of 8–10 best images.
5. **Safari feature band** — dark parallax section: Serengeti & Kilimanjaro.
6. **Stats** — e.g. 150+ weddings · 60+ safaris · 8 years.
7. **Testimonials** — 3–6 quotes with client photo.
8. **Instagram strip** — latest posts.
9. **CTA** — "Let's create something timeless" + form link + WhatsApp.
10. **Footer** — contacts, socials, locations (Arusha · Moshi · Dar es Salaam — confirm).

### Weddings
- Hero, "How I work" (timeline: consultation → engagement shoot → wedding day → gallery delivery → album).
- Featured wedding stories (links to `/portfolio/[slug]`).
- **Packages** (example — prices to be confirmed by Vincy):

| | **Essential** | **Signature** ★ | **Luxury / Destination** |
|---|---|---|---|
| Coverage | 6 hours | 10 hours | Full day + extra day |
| Photographers | 1 | 2 | 2 + assistant |
| Engagement shoot | — | ✓ | ✓ |
| Edited photos | 300+ | 600+ | 900+ |
| Online gallery | ✓ | ✓ | ✓ |
| Album | — | 30-page fine-art | 40-page premium + parents' albums |
| Drone | — | ✓ | ✓ |
| Delivery | 4 weeks | 3 weeks | 3 weeks + 48 h sneak peek |
| Price | From TZS / USD … | … | … |

- Add-ons: extra hour, second photographer, prints, video highlight film, travel.
- FAQ (deposit, travel, delivery, rain plan).

### Safari — Serengeti & Kilimanjaro
- Dark cinematic hero.
- **Serengeti** block: Great Migration, Big Five, best months, sample gallery.
- **Kilimanjaro** block: summit and climb documentation, Amboseli/Kili views.
- **Expedition options:** Day shoot · Multi-day safari photographer · Photography workshop/tour · Lodge & tour-operator content.
- Best-season calendar (animated month strip).
- Gear & ethics (respecting wildlife, licensed guides, park fees not included).
- Enquiry form with dates, group size, park.

### Corporate
- Headshots, conference/event coverage, brand & product, NGO/field documentation.
- Client logo marquee, short case studies, simple rate guide (half-day / full-day).

### Parties & private events
- Birthdays, engagements, baby showers, graduations, private portrait sessions.
- Hourly packages, turnaround time, gallery.

### Indoor studio
- Photos/video tour of the studio, equipment list (backdrops, lights).
- Two options: **Studio session with Vincy** and **Studio hire** (hourly / half-day / day).
- Location map, house rules, booking request.

### Portfolio
- Filter chips by category, masonry grid, PhotoSwipe lightbox.
- Story pages: intro text, location, date, full gallery, "Book a similar shoot".

### About
- Portrait of Vincy, story, approach, awards/features, gear list, "Why clients choose me".

### Contact / Booking
- Smart form: choose service → fields change (wedding date & venue / safari park & group size / company name …).
- Turnstile, saves to D1, emails Vincy, sends auto-reply to the client.
- Buttons: WhatsApp click-to-chat, phone, email. Google Map embed.

---

## 7. Content you (Vincy) need to provide

- [ ] 60–150 best photos, sorted by category (full-resolution JPGs)
- [ ] 1–3 short video clips (drone / safari / wedding) for heroes (optional but strongly recommended)
- [ ] Logo (or I design a wordmark "VincyPix")
- [ ] Bio, portrait photo, years of experience, numbers for the stats strip
- [ ] Final package names, inclusions and prices (TZS and/or USD)
- [ ] Testimonials (name, event, quote, photo with permission)
- [ ] Contact details: phone, WhatsApp, email, studio address, social links
- [ ] Domain name (e.g. `vincypix.com` — do you already own one? On Cloudflare?)

Until these arrive, the site uses clearly-marked placeholder images and text.

---

## 8. SEO & performance

- Per-page titles/descriptions, Open Graph images, `sitemap.xml`, `robots.txt`.
- Schema.org: `LocalBusiness` / `ProfessionalService`, `Offer` for packages, `FAQPage`, `ImageGallery`.
- Target keywords: "wedding photographer Arusha/Tanzania", "Serengeti photography safari", "Kilimanjaro photographer", "corporate photographer Tanzania", "photo studio Arusha".
- Images: AVIF/WebP, responsive `srcset`, lazy loading, blur-up placeholders.
- Videos: compressed MP4/WebM < 3 MB, poster image, no autoplay on data-saver.
- Targets: Lighthouse ≥ 95 performance, LCP < 2.5 s on 4G, CLS < 0.05.
- Accessibility: alt text on every photo, keyboard-friendly lightbox, contrast AA.
- Optional: English + Swahili (Phase 2).

---

## 9. Project structure

```
vincypix/
├─ astro.config.mjs
├─ wrangler.jsonc               # Cloudflare config (assets, D1, R2, vars)
├─ src/
│  ├─ layouts/BaseLayout.astro
│  ├─ components/               # Hero, ServiceCards, Gallery, Lightbox, PackageTable, Stats, Testimonials, CTA, Footer, Nav
│  ├─ motion/                   # gsap setup, reveals, parallax, cursor, lenis
│  ├─ content/
│  │  ├─ portfolio/*.md         # one file per story
│  │  ├─ packages/*.json
│  │  ├─ testimonials/*.json
│  │  └─ journal/*.md
│  ├─ pages/                    # routes listed in the sitemap
│  └─ styles/global.css         # tokens, fonts
├─ public/assets/               # downloaded MotionSites videos, logos, favicons
├─ worker/                      # /api/enquiry handler (Turnstile → D1 → email)
├─ migrations/                  # D1 schema
└─ docs/PLAN.md
```

---

## 10. Build phases

| Phase | What gets done | Output |
|---|---|---|
| **0. Decisions** | Pick base design from free MotionSites cards, confirm colours, fonts, domain | Approved direction |
| **1. Foundation** | Astro + Tailwind + Wrangler setup, design tokens, layout, nav, footer, motion utilities | Deployed skeleton on `*.workers.dev` |
| **2. Home page** | Hero video, services cards, horizontal gallery, stats, testimonials, CTA | Full home page with placeholders |
| **3. Service pages** | Weddings (+packages), Safari, Corporate, Events, Studio | 5 pages |
| **4. Portfolio** | Collections, filters, story pages, lightbox | Working portfolio |
| **5. Booking** | Smart enquiry form, Worker, Turnstile, D1, email notifications | Live leads |
| **6. Content & SEO** | Real photos to R2, copy, schema, sitemap, OG images, journal | Launch-ready content |
| **7. QA & launch** | Lighthouse, mobile testing, accessibility, custom domain + HTTPS, analytics | Live at your domain |
| **8. Phase 2 (optional)** | Client proofing galleries, Swahili, online deposits (Pesapal / Stripe / M-Pesa), CMS UI (Decap/Keystatic) | Extras |

---

## 11. Deployment on Cloudflare

1. `wrangler.jsonc` with static assets from `dist/`, the `/api/*` Worker, D1 binding `DB`, R2 binding `PHOTOS`, Turnstile secret.
2. Connect the GitHub repo to Cloudflare Workers Builds → auto-deploy on `main`, preview URLs on branches.
3. Add custom domain (DNS on Cloudflare), force HTTPS, set cache rules for `/assets/*` and images.
4. Turn on Web Analytics.

---

## 12. Open questions

1. Do you have a domain already? Is it on Cloudflare?
2. Prices: show exact prices, "from" prices, or "request a quote"? TZS, USD, or both?
3. Where is the studio, and which city should the site target first (Arusha? Moshi? Dar?)
4. Should bookings take a deposit online now, or enquiry-only for launch?
5. English only, or English + Swahili?
6. Any photographers' sites you love (for style reference)?
