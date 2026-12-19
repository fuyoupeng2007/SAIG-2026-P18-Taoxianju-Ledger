import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import tailwind from 'tailwindcss'
import autoprefixer from 'autoprefixer'
const path = (name: string) =>
  fileURLToPath(new URL(name, import.meta.url)).replaceAll('\\', '/')
export default defineConfig({
  css: {
    postcss: {
      plugins: [
        tailwind({ content: [path('./index.html'), path('./src/**/*.tsx')] }),
        autoprefixer(),
      ],
    },
  },
  server: {
    host: true,
    strictPort: true,
    port: 3006,
    hmr: false,
    fs: { allow: [path('./'), path('../shared'), path('../node_modules')] },
    proxy: {
      '/api': 'http://127.0.0.1:8006',
      '/ws': { target: 'ws://127.0.0.1:8006', ws: true },
    },
  },
})
