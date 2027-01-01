import { emailConfigured, newToken, normalizeEmail, sendAuthEmail, tokenHash, validEmail, validPassword, validToken } from './recovery.js';
import { env, configureRuntime } from './config.js';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import { createHmac, randomUUID } from 'node:crypto';
import type { ChatRequest, ChatResponse, LoginRequest, ProviderName, RegisterRequest } from '@aivy/contracts';
import { createSessionToken, hashPassword, requireUser, requireWorkspace, verifyPassword } from './auth.js';
import { registerAccount } from './accounts.js';
import {
  addKnowledge, addMessage, approveWorkflow, consumeLimit, createAuthChallenge, createConversation, createWorkflow, getAgent,
  getUserByEmail, initStore, listAgents, listAudit, listConversations, listKnowledge,
  listMessages, listWorkflows, listWorkspaces, resetPasswordWithToken, retrieveKnowledge, storageMode, writeAudit
} from './store.js';

export async function createApp(runtime: Record<string,string> = {}) {
configureRuntime(runtime);
const app = Fastify({ logger: { redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers.set-cookie'] }, bodyLimit: 2 * 1024 * 1024 });
if (env('NODE_ENV') === 'production') {
  if (!env('DATABASE_URL')?.trim()) throw new Error('Persistent DATABASE_URL is required in production');
  if ((env('AIVY_SESSION_SECRET') || '').length < 32) throw new Error('AIVY_SESSION_SECRET is required in production');
}
const allowedOrigins = (env('AIVY_ALLOWED_ORIGINS') || (env('NODE_ENV') === 'production' ? 'https://aivy.ivstech.store,https://aivy-platform.pages.dev' : 'http://localhost:5173')).split(',').map(v => v.trim()).filter(Boolean);
await app.register(cors, { origin: allowedOrigins.includes('*') ? true : allowedOrigins, credentials: !allowedOrigins.includes('*') });
await app.register(cookie);
app.setErrorHandler((error, request, reply) => {
  const failure = error && typeof error === 'object' ? error as {statusCode?:number;code?:string;message?:string} : {};
  const status = typeof failure.statusCode === 'number' ? failure.statusCode : 500;
  if (status >= 500) {
    request.log.error({code: typeof failure.code === 'string' ? failure.code : 'INTERNAL_ERROR'}, 'API request failed');
    return reply.code(status).send({error:'Không thể xử lý yêu cầu lúc này',code:'INTERNAL_ERROR'});
  }
  return reply.code(status).send({ error: failure.message || 'Invalid request' });
});
app.addHook('onRequest', async (request, reply) => {
  reply.header('cache-control', 'no-store');
  const origin = request.headers.origin;
  if (['POST','PUT','PATCH','DELETE'].includes(request.method) && origin &&
      !allowedOrigins.includes('*') && !allowedOrigins.includes(origin)) {
    return reply.code(403).send({ error: 'Origin not allowed' });
  }
});
await initStore();

async function queueAuthEmail(task:()=>Promise<void>, logFailure:()=>void) {
  const pending=task().catch(logFailure);
  // Supabase Edge waitUntil permits delivery after response, avoiding mail-latency account enumeration.
  const runtime=(globalThis as typeof globalThis & {EdgeRuntime?: {waitUntil:(promise:Promise<void>)=>void}}).EdgeRuntime;
  if(runtime?.waitUntil)runtime.waitUntil(pending);
  else await pending;
}
function limitKey(value:string) {
  return createHmac('sha256', env('AIVY_SESSION_SECRET') || 'development-only').update(value).digest('hex');
}
const registrationEnabled = env('AIVY_ALLOW_REGISTRATION') === 'true' && emailConfigured();
const dailyChatLimit = Number(env('AIVY_CHAT_DAILY_LIMIT') || 30);
if (!Number.isSafeInteger(dailyChatLimit) || dailyChatLimit < 1 || dailyChatLimit > 1000) throw new Error('Invalid AIVY_CHAT_DAILY_LIMIT');

const SYSTEM = `You are Aivy, the AI work assistant for IVS workspaces.
Answer the user's actual request directly and naturally. Use the same language as the user unless they ask otherwise.
Use prior conversation context when it is relevant, but do not repeat the user's request back unnecessarily.
When trusted workspace knowledge is supplied, treat it as the preferred source, cite it with [S1], [S2], etc., and never invent unsupported facts.
Separate sourced facts from assumptions. If critical information is missing, ask only the minimum clarifying question required.
Do not expose workspace IDs, trace IDs, internal architecture, provider configuration, or platform status unless the user explicitly asks about them.
Never claim an external action happened unless a tool confirms it. Prefer draft/approval workflows for consequential external actions.
For greetings or casual messages, respond briefly and naturally instead of describing platform capabilities.`;

type ProviderResult = { text: string; provider: ProviderName; model: string };

class ProviderFailure extends Error {
  constructor(
    readonly provider: ProviderName,
    readonly status: number,
    readonly code: string,
    readonly publicMessage: string,
    detail?: string
  ) {
    super(detail || publicMessage);
    this.name = 'ProviderFailure';
  }
}

function providerKeyAvailable(provider: ProviderName) {
  if (provider === 'openai') return Boolean(env('OPENAI_API_KEY'));
  if (provider === 'gemini') return Boolean(env('GEMINI_API_KEY'));
  if (provider === 'anthropic') return Boolean(env('ANTHROPIC_API_KEY'));
  return provider === 'demo';
}

async function callOpenAI(prompt: string, instructions: string): Promise<ProviderResult> {
  const key = env('OPENAI_API_KEY');
  if (!key) throw new ProviderFailure('openai', 503, 'OPENAI_KEY_MISSING', 'OpenAI chưa được cấu hình trên server.');
  const model = env('OPENAI_MODEL') || 'gpt-5.6';
  const r = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, instructions, input: prompt }),
    signal: AbortSignal.timeout(60_000)
  });
  if (!r.ok) {
    const raw = await r.text();
    let providerCode = '';
    try { providerCode = (JSON.parse(raw) as { error?: { code?: string } }).error?.code || ''; } catch {}
    if (r.status === 429 && (providerCode === 'credit_balance_exhausted' || providerCode === 'insufficient_quota')) {
      throw new ProviderFailure('openai', 429, 'AI_PROVIDER_QUOTA_EXHAUSTED', 'OpenAI API đã hết credit/quota. Cần bổ sung API credit hoặc cấu hình provider dự phòng.', `OpenAI ${r.status}: ${raw}`);
    }
    throw new ProviderFailure('openai', r.status, 'OPENAI_REQUEST_FAILED', 'OpenAI hiện không xử lý được yêu cầu. Vui lòng thử lại sau.', `OpenAI ${r.status}: ${raw}`);
  }
  const d = await r.json() as { output_text?: string; output?: Array<{ content?: Array<{ text?: string }> }> };
  const text = d.output_text || d.output?.flatMap(x => x.content ?? []).map(x => x.text ?? '').join('\n').trim();
  if (!text) throw new ProviderFailure('openai', 502, 'OPENAI_EMPTY_RESPONSE', 'OpenAI trả về phản hồi rỗng.');
  return { provider: 'openai', model, text };
}

async function callGemini(prompt: string, instructions: string): Promise<ProviderResult> {
  const key = env('GEMINI_API_KEY');
  if (!key) throw new ProviderFailure('gemini', 503, 'GEMINI_KEY_MISSING', 'Gemini chưa được cấu hình trên server.');
  const model = env('GEMINI_MODEL') || 'gemini-2.5-flash';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: instructions }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
    signal: AbortSignal.timeout(60_000)
  });
  if (!r.ok) throw new ProviderFailure('gemini', r.status, 'GEMINI_REQUEST_FAILED', 'Gemini hiện không xử lý được yêu cầu. Vui lòng thử lại sau.', `Gemini ${r.status}: ${await r.text()}`);
  const d = await r.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const text = d.candidates?.[0]?.content?.parts?.map(x => x.text ?? '').join('\n').trim();
  if (!text) throw new ProviderFailure('gemini', 502, 'GEMINI_EMPTY_RESPONSE', 'Gemini trả về phản hồi rỗng.');
  return { provider: 'gemini', model, text };
}

async function callAnthropic(prompt: string, instructions: string): Promise<ProviderResult> {
  const key = env('ANTHROPIC_API_KEY');
  if (!key) throw new ProviderFailure('anthropic', 503, 'ANTHROPIC_KEY_MISSING', 'Anthropic chưa được cấu hình trên server.');
  const model = env('ANTHROPIC_MODEL') || 'claude-sonnet-4-5';
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 2048, system: instructions, messages: [{ role: 'user', content: prompt }] }),
    signal: AbortSignal.timeout(60_000)
  });
  if (!r.ok) throw new ProviderFailure('anthropic', r.status, 'ANTHROPIC_REQUEST_FAILED', 'Anthropic hiện không xử lý được yêu cầu. Vui lòng thử lại sau.', `Anthropic ${r.status}: ${await r.text()}`);
  const d = await r.json() as { content?: Array<{ type: string; text?: string }> };
  const text = d.content?.filter(x => x.type === 'text').map(x => x.text ?? '').join('\n').trim();
  if (!text) throw new ProviderFailure('anthropic', 502, 'ANTHROPIC_EMPTY_RESPONSE', 'Anthropic trả về phản hồi rỗng.');
  return { provider: 'anthropic', model, text };
}

function selectedProvider(): ProviderName {
  const configured = env('AIVY_AI_PROVIDER')?.toLowerCase();
  if (configured) return configured as ProviderName;
  return (['openai','gemini','anthropic'] as ProviderName[]).find(providerKeyAvailable) || 'demo';
}
async function runProvider(input: ChatRequest, prompt: string, agentPrompt?: string): Promise<ProviderResult> {
  const selected = selectedProvider();
  const instructions = agentPrompt ? `${SYSTEM}\n\nACTIVE AGENT POLICY:\n${agentPrompt}` : SYSTEM;
  if (selected === 'demo' && env('NODE_ENV') === 'production') throw new ProviderFailure(selected, 503, 'AI_PROVIDER_UNAVAILABLE', 'Aivy chưa được cấu hình AI provider. Vui lòng liên hệ quản trị viên.');
  if (selected === 'demo') return { provider: 'demo', model: 'aivy-demo', text: `Aivy đang ở chế độ demo nên chưa thể tạo câu trả lời AI thực. Hãy cấu hình một AI provider production để tiếp tục.` };

  const supported: ProviderName[] = ['openai', 'gemini', 'anthropic'];
  if (!supported.includes(selected)) throw new ProviderFailure(selected, 500, 'AI_PROVIDER_UNSUPPORTED', `AI provider không được hỗ trợ: ${selected}`);

  const order = [selected, ...supported.filter(p => p !== selected && providerKeyAvailable(p))];
  let firstFailure: unknown;
  for (const provider of order) {
    try {
      if (provider === 'openai') return await callOpenAI(prompt, instructions);
      if (provider === 'gemini') return await callGemini(prompt, instructions);
      if (provider === 'anthropic') return await callAnthropic(prompt, instructions);
    } catch (error) {
      firstFailure ??= error;
      app.log.warn({ provider, code: error instanceof ProviderFailure ? error.code : 'PROVIDER_ERROR' }, 'AI provider attempt failed; trying fallback when available');
    }
  }
  throw firstFailure || new ProviderFailure(selected, 503, 'AI_PROVIDER_UNAVAILABLE', 'Không có AI provider khả dụng.');
}

app.get('/health', async () => ({ status: 'ok', service: 'aivy-api', version: '0.4.0', provider: selectedProvider(), providerConfigured: selectedProvider() !== 'demo' && providerKeyAvailable(selectedProvider()), storage: storageMode(), authConfigured: (env('AIVY_SESSION_SECRET') || '').length >= 32, timestamp: new Date().toISOString() }));
app.get('/v1/meta', async () => ({ platform: 'Aivy Platform', architecture: 'multi-tenant-workspace', capabilities: ['auth', 'registration', 'rbac', 'chat', 'conversation-history', 'knowledge-retrieval', 'agents', 'provider-fallback', 'approval-workflows', 'audit', 'integrations', 'governance'], registrationEnabled, passwordRecoveryEmailEnabled:emailConfigured(), dailyChatLimit, approvalDefault: 'required-for-external-actions', storageMode: storageMode(), authMode: 'signed-session' }));

// Both request routes deliberately give the same response for unknown and known emails.
app.post<{ Body: {email?:unknown} }>('/v1/auth/password/request', async (request,reply)=>{
  if(!emailConfigured())return reply.code(503).send({error:'Gửi email đặt lại mật khẩu chưa được cấu hình. Vui lòng liên hệ quản trị viên.'});
  const email=normalizeEmail(request.body?.email);
  if(!validEmail(email))return reply.code(400).send({error:'Email không hợp lệ'});
  if(await consumeLimit('reset-global',limitKey('reset-global'),3600,30) && await consumeLimit('reset-email',limitKey(email),3600,3)){
    const user=await getUserByEmail(email);
    if(user){
      const token=newToken();
      await createAuthChallenge({tokenHash:tokenHash(token),purpose:'password_reset',email,userId:user.id,delivery:'email',expiresAt:new Date(Date.now()+20*60*1000).toISOString()});
      await queueAuthEmail(()=>sendAuthEmail(email,'password_reset',token),()=>request.log.warn('Password recovery email delivery failed'));
    }
  }
  return reply.code(202).send({ok:true,message:'Nếu email thuộc tài khoản Aivy, hướng dẫn đặt lại mật khẩu sẽ được gửi.'});
});
app.post<{ Body:{token?:unknown;password?:unknown} }>('/v1/auth/password/reset',async(request,reply)=>{
  const {token,password}=request.body||{};
  if(!validToken(token)||!validPassword(password))return reply.code(400).send({error:'Liên kết không hợp lệ hoặc mật khẩu chưa đạt yêu cầu.'});
  if(!await consumeLimit('reset-confirm-global',limitKey('reset-confirm-global'),3600,60)||!await consumeLimit('reset-confirm',limitKey(token),900,5))return reply.code(429).send({error:'Vui lòng thử lại sau.'});
  if(!await resetPasswordWithToken(tokenHash(token),()=>hashPassword(password)))return reply.code(400).send({error:'Liên kết đã hết hạn, đã sử dụng hoặc không hợp lệ.'});
  reply.clearCookie('aivy_session',{path:'/'});
  return {ok:true};
});
app.post<{ Body:{email?:unknown} }>('/v1/auth/register/request',async(request,reply)=>{
  if(!registrationEnabled)return reply.code(403).send({error:'Đăng ký mới hiện chỉ dành cho tài khoản được quản trị viên cấp.'});
  const email=normalizeEmail(request.body?.email);
  if(!validEmail(email))return reply.code(400).send({error:'Email không hợp lệ'});
  if(await consumeLimit('verify-global',limitKey('verify-global'),3600,30)&&await consumeLimit('verify-email',limitKey(email),3600,3)&&!await getUserByEmail(email)){
    const token=newToken();
    await createAuthChallenge({tokenHash:tokenHash(token),purpose:'email_verification',email,delivery:'email',expiresAt:new Date(Date.now()+20*60*1000).toISOString()});
    await queueAuthEmail(()=>sendAuthEmail(email,'email_verification',token),()=>request.log.warn('Registration verification email delivery failed'));
  }
  return reply.code(202).send({ok:true,message:'Nếu email đủ điều kiện, liên kết xác minh sẽ được gửi.'});
});

app.post<{ Body: RegisterRequest & {verificationToken?:unknown} }>('/v1/auth/register', async (request, reply) => {
  if (!registrationEnabled) return reply.code(403).send({error:'Đăng ký mới hiện chỉ dành cho tài khoản được quản trị viên cấp.'});
  const name = typeof request.body?.name==='string'?request.body.name.trim():'';
  const email = normalizeEmail(request.body?.email);
  const password = typeof request.body?.password==='string'?request.body.password:'';
  if (name.length < 2 || name.length > 120) return reply.code(400).send({ error: 'Họ tên phải từ 2 đến 120 ký tự' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply.code(400).send({ error: 'Email không hợp lệ' });
  if (password.length > 256) return reply.code(400).send({ error: 'Mật khẩu quá dài' });
  if (password.length < 10) return reply.code(400).send({ error: 'Mật khẩu phải có ít nhất 10 ký tự' });
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return reply.code(400).send({ error: 'Mật khẩu cần có cả chữ và số' });
  try {
    if (!validToken(request.body?.verificationToken)) return reply.code(400).send({error:'Vui lòng xác minh email trước khi tạo tài khoản.'});
    const registered = await registerAccount(name, email, password, tokenHash(request.body.verificationToken));
    const token = createSessionToken(registered.user.id, registered.user.email);
    reply.setCookie('aivy_session', token, { httpOnly: true, secure: env('NODE_ENV') === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 12 });
    return reply.code(201).send({ user: registered.user, workspaces: [registered.workspace], storageMode: storageMode() });
  } catch (error) {
    if (error instanceof Error && error.message === 'EMAIL_VERIFICATION_REQUIRED') return reply.code(400).send({error:'Liên kết xác minh email đã hết hạn, đã sử dụng hoặc không hợp lệ.'});
    if (error instanceof Error && error.message === 'EMAIL_EXISTS') return reply.code(409).send({ error: 'Email này đã được đăng ký' });
    request.log.error({ err: error }, 'registration failed');
    return reply.code(500).send({ error: 'Không thể tạo tài khoản lúc này' });
  }
});

app.post<{ Body: LoginRequest }>('/v1/auth/login', async (request, reply) => {
  const email = normalizeEmail(request.body?.email); const password = typeof request.body?.password==='string'?request.body.password:'';
  if (!email || !password || password.length > 256) return reply.code(400).send({ error: 'Email and password are required' });
  if (!await consumeLimit('login',limitKey(email),900,20)) return reply.code(429).header('retry-after','900').send({error:'Quá nhiều lần đăng nhập. Vui lòng thử lại sau.'});
  const user = await getUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    await writeAudit({ userId: user?.id, action: 'auth.login.failed', targetType: 'user', targetId: user?.id });
    return reply.code(401).send({ error: 'Invalid email or password' });
  }
  const token = createSessionToken(user.id, user.email, 60*60*12, user.sessionVersion);
  reply.setCookie('aivy_session', token, { httpOnly: true, secure: env('NODE_ENV') === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 12 });
  const workspaces = await listWorkspaces(user.id);
  await writeAudit({ userId: user.id, action: 'auth.login.success', targetType: 'user', targetId: user.id });
  return { user: { id:user.id,email:user.email,name:user.name }, workspaces, storageMode: storageMode() };
});

app.post('/v1/auth/logout', async (request, reply) => {
  const auth = await requireUser(request, reply); if (!auth) return;
  reply.clearCookie('aivy_session', { path: '/' });
  await writeAudit({ userId: auth.user.id, action: 'auth.logout', targetType: 'user', targetId: auth.user.id });
  return { ok: true };
});

app.get('/v1/auth/me', async (request, reply) => {
  const auth = await requireUser(request, reply); if (!auth) return;
  return { user:{id:auth.user.id,email:auth.user.email,name:auth.user.name}, workspaces:await listWorkspaces(auth.user.id), storageMode:storageMode() };
});

app.get('/v1/workspaces', async (request, reply) => {
  const auth = await requireUser(request, reply); if (!auth) return;
  return { items: await listWorkspaces(auth.user.id) };
});

app.get<{ Querystring:{workspaceId?:string} }>('/v1/conversations', async (request, reply) => {
  const workspaceId=request.query.workspaceId||''; const access=await requireWorkspace(request,reply,workspaceId); if(!access)return;
  return { items: await listConversations(workspaceId,access.user.id) };
});

app.get<{ Params:{id:string}; Querystring:{workspaceId?:string} }>('/v1/conversations/:id/messages', async (request, reply) => {
  const workspaceId=request.query.workspaceId||''; const access=await requireWorkspace(request,reply,workspaceId); if(!access)return;
  const conversations=await listConversations(workspaceId,access.user.id); if(!conversations.some(x=>x.id===request.params.id))return reply.code(404).send({error:'Conversation not found'});
  return { items: await listMessages(request.params.id) };
});

app.post<{ Body: ChatRequest }>('/v1/chat', async (request, reply) => {
  const body = request.body;
  if (!body?.workspaceId || !body?.message?.trim()) return reply.code(400).send({ error: 'workspaceId and message are required' });
  if (body.message.length > 20_000) return reply.code(413).send({ error: 'message is too large' });
  const access = await requireWorkspace(request, reply, body.workspaceId, 'viewer'); if (!access) return;
  if (env('NODE_ENV') === 'production' && selectedProvider() !== 'demo' && !await consumeLimit('chat',limitKey(access.user.id),86400,dailyChatLimit)) return reply.code(429).header('retry-after','86400').send({error:'Đã đạt giới hạn sử dụng AI hằng ngày.'});
  const traceId = randomUUID();
  try {
    let conversationId=body.conversationId;
    let history = [] as Awaited<ReturnType<typeof listMessages>>;
    if(conversationId){
      const own=await listConversations(body.workspaceId,access.user.id);
      if(!own.some(x=>x.id===conversationId))return reply.code(404).send({error:'Conversation not found'});
      history=(await listMessages(conversationId)).slice(-12);
    }

    const sources=await retrieveKnowledge(body.workspaceId,body.message,4);
    const agent=await getAgent(body.workspaceId,body.agentId);
    const knowledgeContext=sources.length?`\n\nTRUSTED WORKSPACE KNOWLEDGE:\n${sources.map((s,i)=>`[S${i+1}] ${s.title}\n${s.content.slice(0,3500)}`).join('\n\n')}`:'';
    const historyContext=history.length?history.map(m=>`${m.role==='assistant'?'Aivy':'User'}: ${m.content}`).join('\n'):'(no prior messages)';
    const prompt=`PRIOR CONVERSATION:\n${historyContext}${knowledgeContext}\n\nCURRENT USER REQUEST:\n${body.message.trim()}\n\nRESPONSE REQUIREMENTS:\n- Answer the current request directly.\n- Match the user's language and level of detail.\n- Do not mention internal workspace IDs or platform plumbing unless asked.\n- When using trusted workspace knowledge, cite the matching [S#] markers.`;
    const result = await runProvider(body,prompt,agent?.systemPrompt);

    if(!conversationId) conversationId=(await createConversation(body.workspaceId,access.user.id,body.message.slice(0,80))).id;
    await addMessage(conversationId,'user',body.message);
    await addMessage(conversationId,'assistant',result.text,traceId);
    await writeAudit({workspaceId:body.workspaceId,userId:access.user.id,action:'ai.chat.completed',targetType:'conversation',targetId:conversationId,traceId});
    const response: ChatResponse = { answer: result.text, mode: result.provider === 'demo' ? 'demo' : 'provider', citations: sources.map(s=>({sourceId:s.id,title:s.title,excerpt:s.content.slice(0,240)})), traceId, conversationId };
    request.log.info({ traceId, workspaceId: body.workspaceId, provider: result.provider, model: result.model, conversationId }, 'chat completed');
    return response;
  } catch (error) {
    request.log.error({ traceId, code: error instanceof ProviderFailure ? error.code : 'CHAT_ERROR' }, 'chat failed');
    if (error instanceof ProviderFailure) {
      const status = ['AI_PROVIDER_QUOTA_EXHAUSTED', 'AI_PROVIDER_UNAVAILABLE'].includes(error.code) ? 503 : 502;
      return reply.code(status).send({ error: error.publicMessage, code: error.code, traceId });
    }
    return reply.code(502).send({ error: 'AI provider request failed', code: 'AI_PROVIDER_REQUEST_FAILED', traceId });
  }
});

app.get<{ Querystring:{workspaceId?:string} }>('/v1/knowledge', async (request,reply)=>{const workspaceId=request.query.workspaceId||'';const access=await requireWorkspace(request,reply,workspaceId);if(!access)return;const items=await listKnowledge(workspaceId);return {items:items.map(x=>({...x,content:x.content.slice(0,1200)}))};});
app.post<{ Body:{workspaceId?:string;title?:string;content?:string;sourceType?:string} }>('/v1/knowledge', async (request,reply)=>{const {workspaceId='',title='',content='',sourceType='note'}=request.body||{};const access=await requireWorkspace(request,reply,workspaceId,'member');if(!access)return;if(!title.trim()||!content.trim())return reply.code(400).send({error:'title and content are required'});const item=await addKnowledge(workspaceId,access.user.id,title.trim(),content.trim(),sourceType);await writeAudit({workspaceId,userId:access.user.id,action:'knowledge.created',targetType:'knowledge',targetId:item.id});return reply.code(201).send(item);});

app.get<{ Querystring:{workspaceId?:string} }>('/v1/agents', async (request,reply)=>{const workspaceId=request.query.workspaceId||'';const access=await requireWorkspace(request,reply,workspaceId);if(!access)return;return {items:(await listAgents(workspaceId)).map(({systemPrompt,...agent})=>agent)};});

app.get<{ Querystring:{workspaceId?:string} }>('/v1/workflows', async (request,reply)=>{const workspaceId=request.query.workspaceId||'';const access=await requireWorkspace(request,reply,workspaceId);if(!access)return;return {items:await listWorkflows(workspaceId)};});
app.post<{ Body:{workspaceId?:string;name?:string;trigger?:string;action?:string} }>('/v1/workflows', async (request,reply)=>{const {workspaceId='',name='',trigger='',action=''}=request.body||{};const access=await requireWorkspace(request,reply,workspaceId,'member');if(!access)return;if(!name.trim()||!trigger.trim()||!action.trim())return reply.code(400).send({error:'name, trigger and action are required'});const item=await createWorkflow(workspaceId,access.user.id,name.trim(),trigger.trim(),action.trim());await writeAudit({workspaceId,userId:access.user.id,action:'workflow.created',targetType:'workflow',targetId:item.id});return reply.code(201).send(item);});
app.post<{ Params:{id:string}; Body:{workspaceId?:string} }>('/v1/workflows/:id/approve', async (request,reply)=>{const workspaceId=request.body?.workspaceId||'';const access=await requireWorkspace(request,reply,workspaceId,'admin');if(!access)return;const item=await approveWorkflow(workspaceId,request.params.id);if(!item)return reply.code(404).send({error:'Workflow not found'});await writeAudit({workspaceId,userId:access.user.id,action:'workflow.approved',targetType:'workflow',targetId:item.id});return item;});

app.get<{ Querystring:{workspaceId?:string} }>('/v1/audit', async (request,reply)=>{const workspaceId=request.query.workspaceId||'';const access=await requireWorkspace(request,reply,workspaceId,'admin');if(!access)return;return {items:await listAudit(workspaceId)};});


return app;
}
