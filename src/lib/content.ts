// Reads the content files once and hands the pages plain values.
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { fitNote, money, saving, url } from './format';

type ProductData = CollectionEntry<'products'>['data'];

/** A product with its file name (id) and its category's name. */
export type Product = Omit<ProductData, 'category'> & { id: string; category: { id: string; name: string } };

/** The fields the spec list shows; a product and a special's alarm both have them. */
export type Specs = Pick<ProductData, 'imm' | 'glass' | 'shock' | 'siren' | 'factory'>;

export type Category = CollectionEntry<'categories'>['data'] & { id: string; products: Product[] };

export async function business() {
  return (await getEntry('business', 'business'))!.data;
}

export async function stolenCars() {
  return (await getEntry('stolenCars', 'stolen-cars'))!.data;
}

/** A list collection, in the order the entries appear in its file. */
async function inOrder<C extends 'services' | 'remotes'>(name: C) {
  const entries = await getCollection(name);
  return entries.sort((a, b) => a.id.localeCompare(b.id)).map((e) => e.data as CollectionEntry<C>['data']);
}
export const services = () => inOrder('services');
export const remotes = () => inOrder('remotes');

/** Cheapest first; at the same price, by name. */
const byPrice = (a: Product, b: Product) => a.price - b.price || `${a.brand} ${a.model}`.localeCompare(`${b.brand} ${b.model}`);

/** Every category in the editor's order, each with its products, and every product cheapest first. */
export async function catalogue() {
  const categories: Category[] = (await getCollection('categories'))
    .map((e) => ({ ...e.data, id: e.id, products: [] as Product[] }))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const byId = new Map(categories.map((c) => [c.id, c]));
  const products: Product[] = (await getCollection('products'))
    .map((e) => {
      // The content rules have already checked that the category file exists.
      const c = byId.get(e.data.category)!;
      return { ...e.data, id: e.id, category: { id: c.id, name: c.name } };
    })
    .sort(byPrice);
  for (const p of products) byId.get(p.category.id)!.products.push(p);
  return { categories, products };
}

export const categoryUrl = (id: string) => url(`/products/${id}/`);
export const productUrl = (p: Product) => url(`/products/${p.category.id}/${p.id}/`);

async function alarm(ref: { collection: 'products'; id: string }) {
  const entry = await getEntry(ref);
  if (!entry) throw new Error(`specials.json names a product that isn't in src/content/products: "${ref.id}"`);
  return entry.data;
}

/** The specials, with prices, stars and photos filled in from the product files. */
export async function specials() {
  const s = (await getEntry('specials', 'specials'))!.data;
  const lead = await Promise.all(s.lead.options.map(async (o) => ({ ...o, alarm: await alarm(o.alarm) })));
  const alarmDeals = await Promise.all(
    s.alarms.map(async (x) => {
      const a = await alarm(x.alarm);
      return {
        title: x.title ?? `${a.brand} ${a.model}`,
        text: x.text,
        price: money(a.price),
        was: a.was,
        note: fitNote(a.fit),
        stars: a.stars,
        save: x.saveLabel ?? saving(a.price, a.was),
        photo: a.img,
        plate: undefined as string | undefined,
        anchor: undefined as string | undefined,
        onHomePage: x.onHomePage,
      };
    }),
  );
  const more = s.more.map((x) => ({
    title: x.title,
    text: x.text,
    price: (x.from ? 'from ' : '') + money(x.price),
    was: undefined as number | undefined,
    note: x.note,
    stars: x.stars,
    save: undefined as string | undefined,
    photo: x.photo,
    plate: x.plate,
    anchor: x.anchor,
  }));
  return { month: s.month, intro: s.intro, leadTitle: s.lead.title, leadText: s.lead.text, lead, alarmDeals, more };
}
