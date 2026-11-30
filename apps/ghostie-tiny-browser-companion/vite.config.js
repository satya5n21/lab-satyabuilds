import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // Served at /ghostie/ in the combined Cloudflare deployment.
  base: command === 'build' ? '/ghostie/' : '/',
}));
