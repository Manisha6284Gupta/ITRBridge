import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // The filing worker pulls xlsx in, so its bundle is code-split; IIFE cannot express that.
    worker: { format: 'es' },
  },
});
