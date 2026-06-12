import { defineConfig } from 'vite';

export default defineConfig({
  // Owner-facing art drop folder is <repo>/assets/gen/ (see ART-REQUESTS.md);
  // publicDir serves it at <base>/gen/ in dev and copies it into dist/ on build.
  publicDir: 'assets',
  base: './',
  build: { target: 'es2022' },
});
