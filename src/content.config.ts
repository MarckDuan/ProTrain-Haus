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
    sections: z.array(z.object({
      slug: z.string().min(1),
      titleEn: z.string().min(1),
      titleZh: z.string().min(1),
      summaryEn: z.string().min(1),
      summaryZh: z.string().min(1),
      image: z.string().min(1).optional(),
      imageAltEn: z.string().min(1).optional(),
      imageAltZh: z.string().min(1).optional(),
      coverage: z.array(z.object({
        titleEn: z.string().min(1),
        titleZh: z.string().min(1),
      })).min(3).max(5),
      items: z.array(z.object({
        titleEn: z.string().min(1),
        titleZh: z.string().min(1),
        image: z.string().min(1).optional(),
        imageAltEn: z.string().min(1).optional(),
        imageAltZh: z.string().min(1).optional(),
        whatsappMessage: z.string().min(1).optional(),
      })),
    })).min(1),
    order: z.number().int().nonnegative(),
  }),
});

export const collections = { categories };
