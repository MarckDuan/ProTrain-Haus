# ProTrain Haus Development Handoff

## Project purpose

This repository is the mobile-first visual prototype for the ProTrain Haus training enquiry website. Its current business goal is deliberately simple:

1. Help a visitor understand the three training areas quickly.
2. Let the visitor read a short service introduction.
3. Move the detailed discussion to WhatsApp.

This is not a course-management platform. Course menus, photos, dates, pricing, availability and arrangements are currently discussed by staff on WhatsApp.

## Current handoff state

- Active working branch: `codex/courses-whatsapp-prototype`.
- Latest implementation commit before this handoff document: `1b31948` (`refine: redirect root to courses directory`).
- Do not merge this branch into `main` unless the user explicitly confirms the prototype.
- The repository was clean at the start of this handoff update.
- The current prototype builds successfully with Astro static output.

## Current routes

- `/` — a zero-delay static HTML meta refresh to `/courses/`.
- `/courses/` — the training landing page.
- `/courses/cooking/` — Cooking service introduction.
- `/courses/cleaning/` — Cleaning service introduction.
- `/courses/childcare/` — Childcare service introduction.

Keep `/courses/` as the stable course-directory route. When the full company website is created later, replace only `src/pages/index.astro`; do not move the courses pages to `/`.

The ProTrain Haus wordmark in the Header intentionally links to `/`. At present that returns visitors to `/courses/` through the root redirect.

## Technical baseline

- Astro `7.2.0`.
- TypeScript strict configuration.
- Static generation only.
- Native Astro components and native CSS.
- Only small amounts of browser-native JavaScript when genuinely needed.
- No React, Tailwind, component library or Cloudflare Astro SSR adapter.
- Intended future hosting: Cloudflare Workers Static Assets serving the generated `dist/` directory.

Do not introduce SSR, a database, server APIs, login, online payment, an enrolment system, a CMS or new dependencies without an explicit scope change from the user.

## Important files

- `src/pages/index.astro` — temporary root redirect.
- `src/pages/courses/index.astro` — courses landing page.
- `src/pages/courses/[slug].astro` — shared template for all three category pages.
- `src/content/categories/*.json` — structured bilingual category content.
- `src/content.config.ts` — category collection schema.
- `src/config/site.ts` — brand, SEO and WhatsApp configuration.
- `src/components/CategoryCard.astro` — landing-page category card.
- `src/components/WhatsAppButton.astro` — inline WhatsApp CTA and message generation.
- `src/components/SiteHeader.astro` and `SiteFooter.astro` — shared site chrome.
- `src/styles/global.css` — the current responsive visual system.
- `public/images/categories/` — the three current WebP category visuals.
- `artifacts/check-layout.mjs` — local Chromium/Edge layout and full-page screenshot helper.

## Content model

There is one Astro Content Collection: `categories`.

Each category record currently contains:

- `slug`
- `titleEn`
- `titleZh`
- `summaryEn`
- `summaryZh`
- `image`
- `imageAltEn`
- `imageAltZh`
- exactly three bilingual `highlights`
- `order`

Do not add individual course, session, price, availability or booking-state fields unless the business requirements change.

## WhatsApp rules

- Read the number only from `PUBLIC_WHATSAPP_NUMBER`.
- Local testing uses the ignored `.env.local` file.
- Never print, commit or hard-code the real test or business number.
- `.env.example` must contain example formatting only.
- Numbers use international digits only, without `+`, spaces or hyphens.
- Category links must prefill the matching English and Chinese category names.
- If no number is configured, the inline CTA remains visible but disabled.
- Do not automatically send a message; only open WhatsApp with prefilled text.

## Current visual decisions

- Mobile-first, with primary checks at 360–430px and a representative 390px viewport.
- Premium but understated; practical Singapore household-service positioning.
- English is primary; Chinese is secondary and visually quieter.
- Warm off-white, near-black and restrained red accents.
- Existing Cooking, Cleaning and Childcare images must be preserved unless the user supplies replacements.
- The landing page uses three vertical image-led cards on mobile.
- Category pages use a compact service-detail layout and checklist.
- There is no development-preview banner.
- There is no viewport-fixed or floating WhatsApp button.
- WhatsApp CTAs remain inside the normal page flow.
- The Footer contains only the brand and short description; it has no Courses link.
- Do not restore the deleted company-home placeholder.

## Current completed scope

- Mobile-first bilingual courses landing page.
- Three structured category records and three category detail pages.
- Responsive mobile, tablet and desktop layouts.
- Real prototype category images converted to optimized WebP assets.
- Inline WhatsApp enquiry links with category-specific bilingual messages.
- Root-path static redirect to the unchanged `/courses/` route.
- Simplified Header, Footer, process section, final CTA and category checklists.
- Astro type checking and static production builds passing.

## Explicitly out of scope

- Individual course pages or dish galleries.
- Dates, prices, remaining seats or real-time availability.
- Online registration, payment or automatic scheduling.
- User accounts, staff admin, CMS or membership system.
- Database, API or server-rendered functionality.
- Family-management app, AI assistant or hardware features discussed as future ideas.
- Formal Cloudflare deployment, production domain or printed QR code until ownership is confirmed.

## Business information still needed

- Final logo source file and approved brand colours.
- Official WhatsApp Business number.
- Approved bilingual service descriptions and training focus points.
- Approved final photography or AI visuals and confirmation of usage rights.
- Company address and map link if these will be published.
- Confirmation of long-term domain ownership and DNS control.
- Named business owner responsible for final content approval.

Do not assume that `protrainhaus.com` is registered or controlled by the business.

## Local workflow

Install and run:

```powershell
npm.cmd install
npm.cmd run dev -- --host 0.0.0.0
```

Desktop preview is normally `http://localhost:4321/`. A phone on the same network can use `http://<computer-lan-ip>:4321/`.

Validate every implementation change with:

```powershell
npm.cmd run check
npm.cmd run build
```

Minimum regression checks:

- `/` immediately targets `/courses/` and `/courses/` does not redirect back.
- All four `/courses/...` pages build and open.
- Header wordmark still links to `/`.
- WhatsApp links contain the correct bilingual category message.
- 360–430px layouts have no horizontal overflow, overlap or distorted images.
- `.env.local` remains ignored and untracked.

If a temporary preview server or headless browser is started for screenshots, stop it when verification is complete.

## Git workflow

- Continue work on `codex/courses-whatsapp-prototype` unless the user requests a different branch.
- Preserve unrelated user changes and inspect `git status` before editing.
- Keep commits small and intentional.
- Push completed work to the current branch.
- Do not merge into `main` without explicit user approval.

