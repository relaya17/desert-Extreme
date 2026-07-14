import { defineConfig } from 'astro/config';
import netlify from '@astrojs/netlify';

// https://astro.build/config
export default defineConfig({
  // 'hybrid': pages are static by default, routes opt in to server rendering
  // with `export const prerender = false` (used by src/pages/api/contact.js
  // so it can write leads to MongoDB on Netlify).
  output: 'hybrid',
  adapter: netlify(),
  outDir: './dist',
  publicDir: './public',
});
