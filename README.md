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
- `/courses/cleaning/` — Cleaning training introduction
- `/courses/childcare/` — Childcare training introduction

No individual course, price, date, availability or enrolment pages are included.

## WhatsApp testing

Copy `.env.example` to an untracked `.env.local` file and add a test number using digits only, including the country code:

```text
PUBLIC_WHATSAPP_NUMBER=65XXXXXXXX
```

The generated message includes the selected training category in English and Chinese. If no number is configured, WhatsApp buttons remain visible but disabled. Test and official numbers must not be committed to Git.

## Validation

```powershell
npm run check
npm run build
```

The static production output is generated in `dist/`.

## Content structure

- `src/content/categories/` — three structured bilingual training-area records
- `src/config/site.ts` — shared brand, SEO and WhatsApp configuration
- `src/pages/courses/` — courses landing page and shared category-page template
- `public/images/categories/` — optimized category images used by the visual prototype

## Required before publication

- Original logo and confirmed brand colours
- Official WhatsApp Business number
- Approved bilingual category descriptions and training focus points
- Approved AI-generated or real photography with usage rights
- Company address and map link, if they will appear on the future website
- Confirmation of the long-term domain and DNS ownership
- Business owner responsible for final content approval

The code does not assume that `protrainhaus.com` has been purchased or is controlled by the business.
