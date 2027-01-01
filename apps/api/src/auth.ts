import { Buffer } from "node:buffer";
import { env } from './config.js';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Role } from '@aivy/contracts';
import { getMembershipRole, getUserById } from './store.js';

export type SessionPayload = { userId: string; email: string; exp: number; version?: number };

const roleRank: Record<Role, number> = { viewer: 1, member: 2, admin: 3, owner: 4 };

function secret() {
  const value = env('AIVY_SESSION_SECRET');
  if (!value || value.length < 32) throw new Error('AIVY_SESSION_SECRET must be configured with at least 32 characters');
  return value;
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const digest = scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${digest}`;
}

export function verifyPassword(password: string, encoded: string) {
  const [scheme, salt, expected] = encoded.split('$');
  if (scheme !== 'scrypt' || !salt || !expected) return false;
  const actual = scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(actual, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createSessionToken(userId: string, email: string, ttlSeconds = 60 * 60 * 12, version = 0) {
  const payload: SessionPayload = { userId, email, version, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function parseSessionToken(token?: string): SessionPayload | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = createHmac('sha256', secret()).update(body).digest('base64url');
  const a = Buffer.from(sig); const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.userId || !payload.email || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}

export function getRequestToken(request: FastifyRequest) {
  const cookie = request.cookies?.aivy_session;
  if (cookie) return cookie;
  const auth = request.headers.authorization;
  return auth?.startsWith('Bearer ') ? auth.slice(7) : undefined;
}

export async function requireUser(request: FastifyRequest, reply: FastifyReply) {
  const session = parseSessionToken(getRequestToken(request));
  if (!session) { reply.code(401).send({ error: 'Authentication required' }); return null; }
  const user = await getUserById(session.userId);
  if (!user || (session.version ?? 0) !== user.sessionVersion) { reply.code(401).send({ error: 'Phiên đăng nhập hết hiệu lực. Vui lòng đăng nhập lại.' }); return null; }
  return { session, user };
}

export async function requireWorkspace(request: FastifyRequest, reply: FastifyReply, workspaceId: string, minimumRole: Role = 'viewer') {
  const auth = await requireUser(request, reply); if (!auth) return null;
  const role = await getMembershipRole(auth.user.id, workspaceId);
  if (!role || roleRank[role] < roleRank[minimumRole]) { reply.code(403).send({ error: 'Workspace access denied' }); return null; }
  return { ...auth, role };
}
