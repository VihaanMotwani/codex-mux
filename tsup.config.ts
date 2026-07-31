import { defineConfig } from 'tsup'

export default defineConfig({
  entry: {
    server: 'src/electron/server.ts',
  },
  outDir: 'dist-electron',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  clean: true,
  external: ['express'],
})
