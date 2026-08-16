# ProTrain Haus Courses — Visual Prototype

This repository contains a mobile-first bilingual visual prototype for the ProTrain Haus training enquiry experience.

> Images and service descriptions are placeholders. This prototype is not ready for publication or enrolment.

## Local preview

```powershell
npm install
npm run dev
```

On Windows systems that block `npm.ps1`, use:

```powershell
npm.cmd install
npm.cmd run dev
```

Open the URL printed by Astro, normally `http://localhost:4321/`, then visit `/courses/`.

## Prototype pages

- `/` — temporary zero-delay static redirect to `/courses/`
- `/courses/` — training landing page
- `/courses/cooking/` — Cooking training introduction
- `/courses/homecare/` — Home Care training introduction
- `/courses/infantcare/` — Infant Care training introduction
- `/courses/[slug]/[section]/` — secondary training area details with visual course cards where course data exists
- `/courses/pricing/` — bilingual training options and pricing

No date, availability, enrolment or backend booking pages are provided. Course enquiries continue through WhatsApp.

## WhatsApp testing

Copy `.env.example` to an untracked `.env.local` file and add a test number using digits only, including the country code:

```text
PUBLIC_WHATSAPP_NUMBER=65XXXXXXXX
```

The generated message includes the selected training category or sub-course. If no number is configured, WhatsApp buttons remain visible but disabled. Test and official numbers must not be committed to Git.

## Validation

```powershell
npm run check
npm run build
```

The static production output is generated in `dist/`.

## Content structure

- `src/content/categories/` — three bilingual top-level categories with linked secondary areas and optional visual sub-course enquiry data
- `src/config/site.ts` — shared brand, SEO, location status and WhatsApp configuration
- `src/config/pricing.ts` — the single source of truth for approved training options, prices and programme terms
- `src/pages/courses/` — courses landing page plus shared category and secondary-area templates
- `public/images/categories/` — optimized category images used by the visual prototype

## Required before publication

- Original logo and confirmed brand colours
- Official WhatsApp Business number
- Approved bilingual category descriptions and training focus points
- Approved AI-generated or real photography with usage rights
- Confirmed class location and map link
- Confirmation of the long-term domain and DNS ownership
- Business owner responsible for final content approval

The code does not assume that `protrainhaus.com` has been purchased or is controlled by the business.
