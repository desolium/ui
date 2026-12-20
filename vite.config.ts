import { readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { documentation } from './scripts/documentation.ts'

// Prepare every icon and primitive up front. A first import would otherwise
// rebuild the dependency cache and reload open pages.
const modules = (path: string) =>
  readdirSync('node_modules/' + path)
    .filter((file) => file.endsWith('.mjs') && file !== 'index.mjs')
    .map((file) => file.slice(0, -4))
const icons = modules('lucide-react/dist/esm/icons').map((name) => 'lucide-react/icons/' + name)
const primitives = modules('radix-ui/dist')
  .filter((name) => name !== 'internal')
  .map((name) => 'radix-ui/' + name)

export default defineConfig({
  plugins: [react(), documentation()],
  // The dependency scanner cannot read the examples compiled from Markdown.
  optimizeDeps: {
    entries: ['src/kit/index.ts'],
    include: ['react', 'react-dom', 'react-dom/client', 'cmdk', 'lucide-react', ...icons, ...primitives],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// }] },
      },
    },
  },
})
