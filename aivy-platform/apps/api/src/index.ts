import Fastify from 'fastify';
import cors from '@fastify/cors';
import type { ChatRequest, ChatResponse } from '@aivy/contracts';
import { randomUUID } from 'node:crypto';

const app = Fastify({ logger: true });
await app.register(cors, { origin: true });

app.get('/health', async () => ({
  status: 'ok',
  service: 'aivy-api',
  version: '0.1.0',
  provider: process.env.AIVY_AI_PROVIDER ?? 'demo'
}));

app.post<{ Body: ChatRequest }>('/v1/chat', async (request, reply) => {
  const body = request.body;
  if (!body?.workspaceId || !body?.message?.trim()) {
    return reply.code(400).send({ error: 'workspaceId and message are required' });
  }

  // Phase 0 intentionally uses a deterministic demo provider. Provider-specific
  // credentials and calls belong behind this API boundary, never in the browser.
  const response: ChatResponse = {
    answer: `Aivy đã nhận yêu cầu: “${body.message.trim()}”.\n\nĐây là AI Gateway demo của Phase 0. Bước tiếp theo là nối provider thật, retrieval và tool execution theo workspace.`,
    mode: 'demo',
    citations: [],
    traceId: randomUUID()
  };

  return response;
});

const port = Number(process.env.PORT ?? 8787);
await app.listen({ port, host: '0.0.0.0' });
