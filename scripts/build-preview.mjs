import { build } from 'esbuild';

// Bundle light-my-request with its ESM cookie dependencies. Vercel's Node
// loader cannot require() these directly from a CommonJS module.
await build({
  entryPoints: ['src/server/previewHandler.ts'],
  outfile: 'build/preview.mjs',
  format: 'esm',
  platform: 'node',
  target: 'node22',
  bundle: true,
  external: ['express', 'dotenv', 'multer', 'ws', '@vercel/blob', 'vite'],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  define: { 'process.env.NODE_ENV': '"production"' }
});
