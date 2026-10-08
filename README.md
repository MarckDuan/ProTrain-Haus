# ProTrain Haus Training Website

This repository contains the mobile-first bilingual training enquiry website for ProTrain Haus.

The live site is available at [protrainhaus.com](https://protrainhaus.com/). The domain is registered through Cloudflare Registrar and the static Astro site is hosted on Netlify.

## Website scope

The website helps visitors explore four practical training areas:

- Cooking
- Home Care
- Mother & Infant Care
- Home Beauty & Wellness

It is a consultation website rather than a course management platform. Dates, availability, detailed arrangements and enrolment are handled through WhatsApp; there is no backend booking, account or payment system.

## Routes

- `/` — training directory homepage (no redirect)
- `/courses/cooking/` — Cooking training introduction
- `/courses/homecare/` — Home Care training introduction
- `/courses/infantcare/` — Mother & Infant Care training introduction
- `/courses/home-beauty-wellness/` — Home Beauty & Wellness training introduction
- `/courses/[slug]/[section]/` — secondary training area details
- `/courses/pricing/` — bilingual training options and pricing

The training directory is served directly at `/`. The former `/courses/` directory homepage has been removed; category, secondary-area and pricing pages retain their existing paths.

## Deployment

Netlify builds the site as a static Astro project:

```text
Build command: npm run build
Publish directory: dist
```

The WhatsApp Business number must be configured in Netlify as the `PUBLIC_WHATSAPP_NUMBER` environment variable. Use international digits only, without `+`, spaces or hyphens. Never commit a real or test number to Git.

If the variable is unavailable during a build, WhatsApp buttons remain visible but disabled.

## Maintenance

Install dependencies when setting up a new development environment:

```powershell
npm install
```

Before committing website changes, run:

```powershell
npm run check
npm run build
```

The production-ready static output is generated in `dist/`.

## Project structure

- `src/content/categories/` — bilingual category, secondary-area and topic content
- `src/config/site.ts` — brand, SEO, address and WhatsApp configuration
- `src/config/pricing.ts` — approved training options, prices and programme terms
- `src/pages/index.astro` — training directory homepage
- `src/pages/courses/` — pricing page and shared detail routes
- `src/components/` — reusable navigation, cards, enquiry and layout components
- `public/images/` — optimized website images and brand assets

## Content still requiring final business approval

- Final logo source files and confirmed brand colours
- Official WhatsApp Business number
- Approved bilingual descriptions and training focus points
- Final photography and image usage rights
- Final content approval owner

`src/config/site.ts` currently has `prototypeMode` enabled, so generated pages include `noindex, nofollow`. Disable it only when the business is ready for search-engine indexing.
