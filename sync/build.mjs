import { mkdir, readFile, readdir, writeFile, copyFile } from 'node:fs/promises'
import { resolve, dirname, basename } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const frontend = resolve(root, 'docs')
const dist = resolve(root, 'dist')
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg' }
const index = await readFile(resolve(frontend, 'index.html'), 'utf8')
const scripts = [...index.matchAll(/\.\/assets\/(index-[\w-]+\.(?:js|css))/g)].map(match => match[1])
if (scripts.length !== 2) throw new Error('Cannot locate the built frontend assets.')
const photos = (await readdir(resolve(frontend, 'assets'))).filter(file => /^warehouse-preview-[\w-]+\.jpg$/.test(file))
const files = { '/index.html': { type: types['.html'], base64: Buffer.from(index).toString('base64') } }
for (const file of [...scripts, ...photos]) {
  const url = '/assets/' + basename(file)
  const bytes = await readFile(resolve(frontend, 'assets', file))
  files[url] = { type: types[file.slice(file.lastIndexOf('.'))], base64: bytes.toString('base64') }
}
const esbuild = await import(process.env.DEMO_ESBUILD
  ? pathToFileURL(process.env.DEMO_ESBUILD).href
  : 'esbuild')
await esbuild.build({
  stdin: {
    contents: 'import { createSyncHandler } from "./handler.js"; import { demoAssets } from "./assets.js";' +
      'export default { fetch: createSyncHandler(demoAssets(' + JSON.stringify(files) + ')) };',
    resolveDir: resolve(root, 'sync'),
    sourcefile: 'worker-entry.js'
  },
  bundle: true,
  format: 'esm',
  outfile: resolve(dist, 'server/index.js')
})
const migration = '0000_demo_sessions.sql'
for (const relative of ['.openai/hosting.json', '.openai/drizzle/' + migration]) {
  const output = resolve(dist, relative)
  await mkdir(dirname(output), { recursive: true })
  await copyFile(resolve(root, relative === '.openai/drizzle/' + migration ? 'sync/drizzle/' + migration : relative), output)
}
await writeFile(resolve(dist, 'server/wrangler.json'), JSON.stringify({
  main: 'index.js', compatibility_date: '2026-01-01',
  d1_databases: [{ binding: 'DB', database_name: 'warehouse-dispatch-demo', database_id: '00000000-0000-4000-8000-000000000000' }]
}))
console.log('Built the demonstration worker, frontend and migration.')
