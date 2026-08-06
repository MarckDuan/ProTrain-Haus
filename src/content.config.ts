import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const bilingualText = z.object({
  en: z.string().min(1),
  zh: z.string().min(1),
});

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
    supportsCustomTraining: z.boolean().default(false),
    order: z.number().int().nonnegative(),
  }),
});

const courses = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/courses' }),
  schema: z.object({
    code: z.string().min(1),
    category: z.string().min(1),
    titleEn: z.string().min(1),
    titleZh: z.string().min(1),
    summaryEn: z.string().min(1),
    summaryZh: z.string().min(1),
    highlights: z.array(bilingualText).min(1),
    images: z.array(z.object({
      src: z.string().min(1),
      altEn: z.string().min(1),
      altZh: z.string().min(1),
    })).min(1),
    duration: bilingualText,
    format: bilingualText,
    price: z.object({
      currency: z.literal('SGD'),
      amount: z.number().positive(),
      noteEn: z.string().optional(),
      noteZh: z.string().optional(),
    }),
    bookingMode: z.enum(['scheduled', 'enquiry', 'custom']),
    sessions: z.array(z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    })).default([]),
    featured: z.boolean().default(false),
    published: z.boolean().default(false),
    order: z.number().int().nonnegative(),
  }),
});

export const collections = { categories, courses };
