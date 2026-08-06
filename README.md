# ProTrain Haus Course Directory — Visual Prototype

This repository contains the first-stage, local-only visual prototype for the ProTrain Haus bilingual employer course directory.

> All course details, dates, prices, contact information and illustrations are placeholder content. This prototype must not be used for enrolment or publication.

## Local preview

```powershell
npm install
npm run dev
```

Open the URL printed by Astro, normally `http://localhost:4321/`.

## Validation

```powershell
npm run check
npm run build
```

The static production output is generated in `dist/`.

## Prototype pages

- `/` — mobile-first employer course directory homepage
- `/category/chinese-family-cooking/` — Chinese Family Cooking category prototype
- `/course/quick-breakfast-course/` — Quick Breakfast Course detail prototype

Only the Chinese Family Cooking category is linked in this phase. The other seven category cards intentionally show “Coming Soon” without links.

## Content locations

- `src/content/categories/` — eight structured category records
- `src/content/courses/` — structured course records
- `src/config/site.ts` — company, contact, SEO and prototype settings
- `src/data/pricing.ts` — training options and placeholder prices
- `src/data/programLevels.ts` — prototype Chinese cooking pathway copy
- `public/images/placeholders/` — clearly labelled local placeholder illustrations

## Required before real content work

- Original brand logo and confirmed brand colours
- Official WhatsApp number
- Company address and map link
- Confirmed bilingual course names, codes, summaries and learning content
- Licensed course photography
- Confirmed prices, durations, formats and future dates

The WhatsApp buttons remain disabled until an official number is provided in `src/config/site.ts`.
