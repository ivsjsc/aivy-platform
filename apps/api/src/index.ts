import Fastify from 'fastify';
import cors from '@fastify/cors';
import { randomUUID } from 'node:crypto';
import type { ChatRequest, ChatResponse, ProviderName } from '@aivy/contracts';
import { registerWebApp } from './static.js';

const app = Fastify({ logger: true });
const allowedOrigins = (process.env.AIVY_ALLOWED_ORIGINS || '*').split(',').map(v => v.trim()).filter(Boolean);
await app.register(cors, { origin: allowedOrigins.includes('*') ? true : allowedOrigins, credentials: !allowedOrigins.includes('*') });

const SYSTEM = `You are Aivy, the AI work assistant for IVS workspaces. Work only within the active workspace context. Separate sourced facts from assumptions. Never claim an external action happened unless a tool confirms it. Prefer draft/approval workflows for consequential actions.`;

type ProviderResult = { text: string; provider: ProviderName; model: string };

async function runProvider(input: ChatRequest): Promise<ProviderResult> {
  const provider = (process.env.AIVY_AI_PROVIDER || 'demo').toLowerCase() as ProviderName;
  if (provider === 'demo') return { provider, model: 'aivy-demo', text: `Aivy đã nhận yêu cầu trong workspace **${input.workspaceId}**:\n\n“${input.message.trim()}”\n\nAI Gateway đang chạy ở **demo mode**. Cấu hình provider key trên server sẽ kích hoạt model thật mà không thay đổi frontend.` };

  if (provider === 'openai') {
    const key = process.env.OPENAI_API_KEY; if (!key) throw new Error('OPENAI_API_KEY missing');
    const model = process.env.OPENAI_MODEL || 'gpt-5.6';
    const r = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ model, instructions: SYSTEM, input: input.message }) });
    if (!r.ok) throw new Error(`OpenAI ${r.status}: ${await r.text()}`);
    const d = await r.json() as { output_text?: string; output?: Array<{ content?: Array<{ text?: string }> }> };
    const text = d.output_text || d.output?.flatMap(x => x.content ?? []).map(x => x.text ?? '').join('\n').trim();
    if (!text) throw new Error('OpenAI empty response');
    return { provider, model, text };
  }

  if (provider === 'gemini') {
    const key = process.env.GEMINI_API_KEY; if (!key) throw new Error('GEMINI_API_KEY missing');
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: input.message }] }] }) });
    if (!r.ok) throw new Error(`Gemini ${r.status}: ${await r.text()}`);
    const d = await r.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = d.candidates?.[0]?.content?.parts?.map(x => x.text ?? '').join('\n').trim();
    if (!text) throw new Error('Gemini empty response');
    return { provider, model, text };
  }

  if (provider === 'anthropic') {
    const key = process.env.ANTHROPIC_API_KEY; if (!key) throw new Error('ANTHROPIC_API_KEY missing');
    const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5';
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model, max_tokens: 2048, system: SYSTEM, messages: [{ role: 'user', content: input.message }] }) });
    if (!r.ok) throw new Error(`Anthropic ${r.status}: ${await r.text()}`);
    const d = await r.json() as { content?: Array<{ type: string; text?: string }> };
    const text = d.content?.filter(x => x.type === 'text').map(x => x.text ?? '').join('\n').trim();
    if (!text) throw new Error('Anthropic empty response');
    return { provider, model, text };
  }

  throw new Error(`Unsupported provider: ${provider}`);
}

app.get('/health', async () => ({ status: 'ok', service: 'aivy-api', version: '0.1.0', provider: process.env.AIVY_AI_PROVIDER || 'demo', timestamp: new Date().toISOString() }));
app.get('/v1/meta', async () => ({ platform: 'Aivy Platform', architecture: 'multi-tenant-workspace', capabilities: ['chat', 'knowledge', 'agents', 'workflows', 'integrations', 'governance'], approvalDefault: 'required-for-external-actions' }));

app.post<{ Body: ChatRequest }>('/v1/chat', async (request, reply) => {
  const body = request.body;
  if (!body?.workspaceId || !body?.message?.trim()) return reply.code(400).send({ error: 'workspaceId and message are required' });
  if (body.message.length > 20_000) return reply.code(413).send({ error: 'message is too large' });
  const traceId = randomUUID();
  try {
    const result = await runProvider(body);
    const response: ChatResponse = { answer: result.text, mode: result.provider === 'demo' ? 'demo' : 'provider', citations: [], traceId };
    request.log.info({ traceId, workspaceId: body.workspaceId, provider: result.provider, model: result.model }, 'chat completed');
    return response;
  } catch (error) {
    request.log.error({ traceId, err: error }, 'chat failed');
    return reply.code(502).send({ error: 'AI provider request failed', traceId });
  }
});

await registerWebApp(app);
await app.listen({ port: Number(process.env.PORT || 8787), host: '0.0.0.0' });
