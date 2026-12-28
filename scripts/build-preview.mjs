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

const preview = process.env.VERCEL_ENV === 'preview' && process.env.TT_DEMO_KEY;
const exhibit = process.env.VERCEL_ENV === 'production' && process.env.TT_PUBLIC_DEMO_KEY;
if (preview || exhibit) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('Missing private store.');
  // Run fixture checks in a separate process so its credentials never affect setup.
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath,['scripts/check-preview-login.mjs'],{stdio:'inherit'});
  await import('./prepare-exhibit.mjs');
}
