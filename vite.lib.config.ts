import {defineConfig} from 'vite'

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'lib',
    lib: {entry: 'src/library.ts', formats: ['es'], fileName: 'index', cssFileName: 'styles'},
    rolldownOptions: {
      external: [/^react(?:-dom)?(?:\/|$)/, /^radix-ui\//, /^lucide-react\//, /^cmdk$/],
      output: {banner: '"use client";'},
    }
  },
})
