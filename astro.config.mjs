// Astro settings. Every page is built ahead of time into plain HTML in dist/.
import { defineConfig } from 'astro/config';

export default defineConfig({
  // The demo is served from a folder, https://devx.nz/demos/caralarm/, not a domain root.
  // Links to our own pages and files go through url() in src/lib/format.ts so they include it.
  // For a site on its own domain, remove this line.
  base: '/demos/caralarm',
  // Each page becomes a folder with an index.html, so addresses have no .html (/alarms/, /specials/).
  build: { format: 'directory' },
  trailingSlash: 'always',
  // Keep single spaces between inline elements, as a hand-written HTML page would (Astro 7's default strips them).
  compressHTML: true,
});
