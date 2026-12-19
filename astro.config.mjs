import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  integrations: [react()],
  redirects: { '/sketches': `${(process.env.SITE_BASE || '').replace(/\/$/, '')}/` },
  devToolbar: { enabled: false },
  site: process.env.SITE_URL || undefined,
  base: process.env.SITE_BASE || '/',
  build: { inlineStylesheets: 'auto' },
});
