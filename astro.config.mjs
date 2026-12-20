import { defineConfig } from 'astro/config'

export default defineConfig({
  output: 'static',
  compressHTML: false,
  devToolbar: { enabled: false },
  vite: {
    // The site's content security policy only allows external scripts.
    build: { assetsInlineLimit: 0 },
  },
})
