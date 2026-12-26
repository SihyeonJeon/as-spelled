// Serves the built page and the /api functions on this machine: npm run build, then SIGN_SPEAK_API_KEY=... TOKEN_SECRET=... npm run dev
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = new URL('..', import.meta.url).pathname, port = Number(process.env.PORT ?? 5180);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.json': 'application/json' };
const headers = Object.fromEntries(JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8')).headers[0].headers.map((h) => [h.key, h.value]));

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    const api = /^\/api\/([a-z]+)$/.exec(url.pathname);
    if (api) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const handler = (await import(join(root, 'api', api[1] + '.js')))[req.method];
      const out = await handler(new Request(url, { method: req.method, headers: req.headers, body: req.method === 'GET' ? undefined : Buffer.concat(chunks) }));
      res.writeHead(out.status, Object.fromEntries(out.headers));
      return res.end(Buffer.from(await out.arrayBuffer()));
    }
    const path = normalize(url.pathname);
    const file = await readFile(join(root, 'dist', path)).catch(() => readFile(join(root, 'dist/index.html')));
    res.writeHead(200, { ...headers, 'Content-Type': types[extname(path)] ?? (path.includes('.') ? 'application/octet-stream' : types['.html']) });
    res.end(file);
  } catch (e) { console.error(e instanceof Error ? e.name : "error"); res.writeHead(500).end(); }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));
