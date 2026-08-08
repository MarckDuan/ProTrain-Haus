import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const categories = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/categories' }),
  schema: z.object({
    slug: z.string().min(1),
    titleEn: z.string().min(1),
    titleZh: z.string().min(1),
    summaryEn: z.string().min(1),
    summaryZh: z.string().min(1),
    image: z.string().min(1),
    imageAltEn: z.string().min(1),
    imageAltZh: z.string().min(1),
    highlights: z.array(z.object({
      en: z.string().min(1),
      zh: z.string().min(1),
    })).length(3),
    order: z.number().int().nonnegative(),
  }),
});

export const collections = { categories };
