import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./dist/', import.meta.url));
const port = Number(process.env.PORT || 8080);
const host = '0.0.0.0';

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

const server = createServer(async (req, res) => {
  try {
    const pathname = req.url || '/';
    let target = safePath(pathname);
    let info;
    try {
      info = await stat(target);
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
    res.statusCode = 500;
    res.setHeader('content-type', 'text/plain; charset=utf-8');
    res.end('Aivy web server error');
  }
});

server.listen(port, host, () => {
  console.log(`Aivy web listening on http://${host}:${port}`);
});
