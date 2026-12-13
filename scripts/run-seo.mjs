import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const rootDir = process.cwd();
const cacheDir = path.join(rootDir, 'node_modules', '.cache');
fs.mkdirSync(cacheDir, { recursive: true });
const outFile = path.join(cacheDir, 'generate-seo.mjs');

esbuild.buildSync({
  entryPoints: [path.join(rootDir, 'scripts', 'generate-seo.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: outFile,
  logLevel: 'silent',
});

const mod = await import(pathToFileURL(outFile).href);
await mod.generateSeoArtifacts(rootDir);
