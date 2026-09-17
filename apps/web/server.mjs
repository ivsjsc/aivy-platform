// Aivy production web server: static SPA + same-origin API proxy.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./dist/', import.meta.url));
const port = Number(process.env.PORT || 8080);
const host = '0.0.0.0';
const apiOrigin = (process.env.AIVY_API_ORIGIN || 'https://aivy-platform-api-production.up.railway.app').replace(/\/$/, '');

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

function safePath(pathname) {
  const decoded = decodeURIComponent(pathname.split('?')[0]);
  const relative = normalize(decoded).replace(/^([/\\])+/, '');
  return join(root, relative);
}

async function readRequestBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

async function proxyApi(req, res) {
  const target = new URL(req.url || '/', `${apiOrigin}/`);
  const headers = new Headers();

  for (const [key, value] of Object.entries(req.headers)) {
    if (!value || ['host', 'connection', 'content-length'].includes(key.toLowerCase())) continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }

  headers.set('x-forwarded-host', req.headers.host || '');
  headers.set('x-forwarded-proto', 'https');

  const upstream = await fetch(target, {
    method: req.method,
    headers,
    body: await readRequestBody(req),
    redirect: 'manual'
  });

  res.statusCode = upstream.status;
  for (const name of ['content-type', 'cache-control', 'location']) {
    const value = upstream.headers.get(name);
    if (value) res.setHeader(name, value);
  }

  const cookies = typeof upstream.headers.getSetCookie === 'function' ? upstream.headers.getSetCookie() : [];
  if (cookies.length) res.setHeader('set-cookie', cookies);
  else {
    const cookie = upstream.headers.get('set-cookie');
    if (cookie) res.setHeader('set-cookie', cookie);
  }

  res.setHeader('x-content-type-options', 'nosniff');
  const payload = Buffer.from(await upstream.arrayBuffer());
  res.end(payload);
}

const server = createServer(async (req, res) => {
  try {
    const pathname = req.url || '/';

    if (pathname === '/health' || pathname.startsWith('/v1/')) {
      await proxyApi(req, res);
      return;
    }

    let target = safePath(pathname);
    try {
      const info = await stat(target);
      if (info.isDirectory()) target = join(target, 'index.html');
      await stat(target);
    } catch {
      target = join(root, 'index.html');
    }

    const body = await readFile(target);
    res.statusCode = 200;
    res.setHeader('content-type', mime[extname(target)] || 'application/octet-stream');
    res.setHeader('cache-control', extname(target) === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable');
    res.setHeader('x-content-type-options', 'nosniff');
    res.end(body);
  } catch (error) {
    console.error(error);
    res.statusCode = 502;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Aivy upstream unavailable' }));
  }
});

server.listen(port, host, () => {
  console.log(`Aivy web listening on http://${host}:${port}; API proxy -> ${apiOrigin}`);
});
