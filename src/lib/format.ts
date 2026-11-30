/** "/alarms/" becomes "/demos/caralarm/alarms/", using base in astro.config.mjs. Use it for every link to our own pages and files. */
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
export const url = (path: string) => base + path;

/** $599 or $594.14, the way the shop writes prices. */
export const money = (n: number) => '$' + (n % 1 ? n.toFixed(2) : String(n));

/** "09 377 7716" becomes "tel:+6493777716". */
export const tel = (nz: string) => 'tel:+64' + nz.replace(/\D/g, '').replace(/^0/, '');

/** "fitted" becomes "Fitted, incl GST". */
export const fitNote = (fit: string) => fit.charAt(0).toUpperCase() + fit.slice(1) + ', incl GST';

/** "Save $100" when there is an old price. */
export const saving = (price: number, was?: number) =>
  was ? 'Save ' + money(Math.round((was - price) * 100) / 100) : undefined;
