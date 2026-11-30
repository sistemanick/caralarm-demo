// The rules for the content files in src/content/.
// If a file breaks a rule, the build stops with a message naming the file and the field,
// and nothing is published, so the live site stays as it was.
// Products and categories are edited with Pages CMS (see .pages.yml), one JSON file per entry.
import { existsSync } from 'node:fs';
import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** One JSON file per entry, named by its file: src/content/products/mongoose-m60g.json is "mongoose-m60g". */
const folder = (base: string) =>
  glob({ pattern: '*.json', base, generateId: ({ entry }) => entry.replace(/\.json$/, '') });

/** The editor may save a field that was emptied as "" or null; both count as not filled in. */
const blank = (value: unknown) => (value === '' || value === null ? undefined : value);
const optional = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(blank, schema.optional());
const withDefault = <T extends z.ZodTypeAny>(schema: T, value: z.input<T>) => z.preprocess(blank, schema.default(value));

/** A JSON file holding one object: the whole file is one entry. */
const single = (path: string, id: string) =>
  file(path, { parser: (text) => [{ id, ...JSON.parse(text) }] });

/** A JSON file holding a list: entries are numbered in the order they appear. */
const list = (path: string) =>
  file(path, {
    parser: (text) => JSON.parse(text).map((item: object, i: number) => ({ id: String(i + 1).padStart(3, '0'), ...item })),
  });

const phone = z.string().regex(/^0\d{1,2} \d{3} \d{3,4}$/, 'Write phone numbers like 09 377 7716 or 021 955 424');

/** A product photo's address, such as /assets/img/products/m60g.jpg, checked against the file in public/. */
const photo = z.string().superRefine((path, ctx) => {
  if (!path.startsWith('/assets/img/products/') || !existsSync(`public${path}`)) {
    ctx.addIssue({ code: 'custom', message: `There is no photo at public${path}` });
  }
});

/** The editor saves a category as its file, such as src/content/categories/car-alarms.json.
 *  The build checks the file exists and keeps its name, car-alarms. */
const category = z
  .string()
  .superRefine((path, ctx) => {
    if (!/^src\/content\/categories\/[^/]+\.json$/.test(path) || !existsSync(path)) {
      ctx.addIssue({ code: 'custom', message: `There is no category file ${path}` });
    }
  })
  .transform((path) => path.slice(path.lastIndexOf('/') + 1, -'.json'.length));

const stars = z.number().int().min(0).max(5);

const business = defineCollection({
  loader: single('src/content/business.json', 'business'),
  schema: z.object({
    name: z.string(),
    legalName: z.string(),
    phone,
    afterHours: phone,
    hibiscusCoast: phone,
    address: z.string(),
    area: z.string(),
    directions: z.string(),
    hours: z.array(z.string()).min(1),
    mobileService: z.string(),
  }),
});

const categories = defineCollection({
  loader: folder('./src/content/categories'),
  schema: z.object({
    name: z.string().min(1),
    intro: optional(z.string()),
    order: withDefault(z.number(), 100),
    // Categories in the finder are compared with its filters (stars, vehicle, factory remote).
    finder: withDefault(z.boolean(), false),
  }),
});

const products = defineCollection({
  loader: folder('./src/content/products'),
  schema: z
    .object({
      brand: z.string().min(1),
      model: z.string().min(1),
      category,
      price: z.number().positive(),
      was: optional(z.number().positive()),
      from: withDefault(z.boolean(), false),
      fit: z.enum(['fitted', 'unit only, fitting extra', 'recommended retail', 'price can vary by bike']),
      blurb: z.string().max(110, 'Keep the short description under 110 characters so the cards line up'),
      description: optional(z.string()),
      img: optional(photo),
      tile: optional(z.string()),
      special: optional(z.string()),
      stars: withDefault(stars, 0),
      v: withDefault(z.enum(['12V', '24V', 'Motorbike']), '12V'),
      factory: withDefault(z.boolean(), false),
      imm: optional(z.number().int().min(1).max(5)),
      shock: optional(z.string()),
      glass: optional(z.string()),
      siren: optional(z.string()),
    })
    .superRefine((a, ctx) => {
      if (a.was !== undefined && a.was <= a.price) {
        ctx.addIssue({ code: 'custom', path: ['was'], message: `The old price (${a.was}) must be higher than the price (${a.price})` });
      }
      if (!a.img && !a.tile) {
        ctx.addIssue({ code: 'custom', path: ['img'], message: 'Give either a photo or a label instead of a photo' });
      }
    }),
});

const stolenCars = defineCollection({
  loader: single('src/content/stolen-cars.json', 'stolen-cars'),
  schema: z.object({
    intro: z.string(),
    source: z.string(),
    defaultAdvice: z.string(),
    cars: z
      .array(
        z.object({
          plate: z.string().max(7, 'Number plates have at most 7 characters'),
          car: z.string(),
          short: z.string(),
          advice: z.string().optional(),
        }),
      )
      .min(1)
      .max(10),
  }),
});

const services = defineCollection({
  loader: list('src/content/services.json'),
  schema: z.object({
    name: z.string(),
    text: z.string(),
    price: z.string(),
    note: z.string().optional(),
    link: z.string().startsWith('/', 'Links to our own pages start with /').optional(),
  }),
});

const remotes = defineCollection({
  loader: list('src/content/remotes.json'),
  schema: z.object({ name: z.string(), price: z.string() }),
});

// Alarm specials point at a product file, so the price is only ever written once.
const specials = defineCollection({
  loader: single('src/content/specials.json', 'specials'),
  schema: z.object({
    month: z.string(),
    intro: z.string(),
    lead: z.object({
      title: z.string(),
      text: z.string(),
      options: z
        .array(z.object({ alarm: reference('products'), note: z.string(), onHomePage: z.boolean().default(false) }))
        .min(1)
        .max(2),
    }),
    alarms: z.array(
      z.object({
        alarm: reference('products'),
        title: z.string().optional(),
        text: z.string(),
        saveLabel: z.string().optional(),
        onHomePage: z.boolean().default(false),
      }),
    ),
    more: z.array(
      z
        .object({
          title: z.string(),
          text: z.string(),
          price: z.number().positive(),
          from: z.boolean().default(false),
          note: z.string(),
          stars: stars.default(0),
          photo: photo.optional(),
          plate: z.string().max(7).optional(),
          anchor: z.string().regex(/^[a-z-]+$/, 'Use lowercase letters and hyphens').optional(),
        })
        .refine((s) => s.photo || s.plate, { message: 'Give either a photo or a number plate', path: ['photo'] }),
    ),
  }),
});

export const collections = { business, categories, products, stolenCars, services, remotes, specials };
