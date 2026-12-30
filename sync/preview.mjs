import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { readFile, readdir, stat } from 'node:fs/promises'
import { dirname, extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'
import { createSyncHandler } from './handler.js'

const here = dirname(fileURLToPath(import.meta.url))
const docs = resolve(process.env.WAREHOUSE_PREVIEW_DOCS || resolve(here, '../docs'))
const fileTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg' }

export async function localDatabase(path = ':memory:') {
  const sqlite = new DatabaseSync(path)
  const migrationDir = resolve(here, 'drizzle')
  for (const filename of (await readdir(migrationDir)).filter(name => name.endsWith('.sql')).sort()) {
    sqlite.exec(await readFile(resolve(migrationDir, filename), 'utf8'))
  }
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql)
      return {
        first: async () => statement.get(),
        bind: (...values) => ({
          first: async () => statement.get(...values),
          run: async () => ({ meta: { changes: statement.run(...values).changes } })
        })
      }
    },
    close: () => sqlite.close()
  }
}

export async function startSyncPreview(port = 8787) {
  const DB = await localDatabase()
  const api = createSyncHandler()
  const server = createServer(async (incoming, outgoing) => {
    try {
      const url = new URL(incoming.url, 'http://127.0.0.1:' + server.address().port)
      if (url.pathname.startsWith('/api/')) {
        const hasBody = !['GET', 'HEAD'].includes(incoming.method)
        const response = await api(new Request(url, {
          method: incoming.method,
          headers: incoming.headers,
          ...(hasBody ? { body: Readable.toWeb(incoming), duplex: 'half' } : {})
        }), { DB })
        outgoing.writeHead(response.status, Object.fromEntries(response.headers))
        outgoing.end(Buffer.from(await response.arrayBuffer()))
        return
      }
      const path = resolve(docs, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
      if (!path.startsWith(docs + sep) || !(await stat(path).catch(() => null))?.isFile()) {
        outgoing.writeHead(404).end()
        return
      }
      outgoing.writeHead(200, { 'Content-Type': fileTypes[extname(path)] || 'application/octet-stream' })
      outgoing.end(await readFile(path))
    } catch (error) {
      console.error('Local sync preview request failed', error.message)
      outgoing.writeHead(500).end()
    }
  })
  server.once('close', () => DB.close())
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve))
  return server
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await startSyncPreview()
  console.log('Shared demo preview http://127.0.0.1:' + server.address().port + '/')
}
