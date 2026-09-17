import type { FastifyInstance, FastifyReply } from 'fastify';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const MIME: Record<string, string> = {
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

function insideRoot(root: string, candidate: string) {
  return candidate === root || candidate.startsWith(`${root}${sep}`);
}

async function sendFile(reply: FastifyReply, file: string) {
  const body = await readFile(file);
  const ext = extname(file);
  reply.type(MIME[ext] || 'application/octet-stream');
  reply.header('x-content-type-options', 'nosniff');
  reply.header('x-frame-options', 'SAMEORIGIN');
  reply.header('referrer-policy', 'strict-origin-when-cross-origin');
  reply.header('cache-control', ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable');
  return reply.send(body);
}

export async function registerWebApp(app: FastifyInstance) {
  const root = resolve(process.cwd(), 'apps/web/dist');
  const index = resolve(root, 'index.html');

  app.get('/', async (_request, reply) => sendFile(reply, index));

  app.get('/*', async (request, reply) => {
    const raw = request.raw.url || '/';
    let pathname = '/';
    try {
      pathname = decodeURIComponent(new URL(raw, 'http://aivy.local').pathname);
    } catch {
      return reply.code(400).send('Bad request');
    }

    const relative = pathname.replace(/^\/+/, '');
    let target = resolve(root, relative || 'index.html');
    if (!insideRoot(root, target)) return reply.code(403).send('Forbidden');

    try {
      const info = await stat(target);
      if (info.isDirectory()) target = resolve(target, 'index.html');
      await stat(target);
    } catch {
      target = index;
    }

    return sendFile(reply, target);
  });
}
