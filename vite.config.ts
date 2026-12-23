import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// relative base './' ensures zero-config deployment on GitHub Pages, Cloudflare Pages, or Netlify
export default defineConfig({
  base: './',
  plugins: [vue()],
  server: {
    host: '0.0.0.0',
    port: 5180,
  },
})
