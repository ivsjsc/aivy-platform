import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
const dependencies = ['fastify', '@fastify/cors', '@fastify/cookie', 'postgres'];
const pinned = Object.fromEntries(dependencies.map(name => {
  const version = lock.packages['node_modules/' + name]?.version;
  if (!version) throw new Error('Missing locked dependency: ' + name);
  return [name, 'npm:' + name + '@' + version];
}));
await build({
  entryPoints: ['apps/api/src/app.ts'],
  outfile: 'supabase/functions/aivy-gateway/app.generated.mjs',
  platform: 'node',
  format: 'esm',
  target: 'es2022',
  bundle: true,
  sourcemap: false,
  plugins: [{ name: 'deno-npm', setup(plugin) {
    plugin.onResolve({filter:/^(fastify|@fastify\/cors|@fastify\/cookie|postgres)$/},
      args => ({path: pinned[args.path], external: true}));
  }}],
});
console.log('Aivy Edge API generated with pinned runtime packages.');
