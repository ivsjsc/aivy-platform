import { env } from './config.js';
import postgres from 'postgres';
import { randomUUID } from 'node:crypto';
import type { Role } from '@aivy/contracts';

export type UserRecord = { id: string; email: string; name: string; passwordHash: string; sessionVersion: number };
export type WorkspaceAccess = { id: string; organizationId: string; name: string; slug: string; role: Role };
export type ConversationRecord = { id: string; workspaceId: string; userId: string; title: string; createdAt: string; updatedAt: string };
export type MessageRecord = { id: string; conversationId: string; role: 'user' | 'assistant'; content: string; traceId?: string; createdAt: string };
export type KnowledgeRecord = { id: string; workspaceId: string; title: string; content: string; sourceType: string; createdBy: string; createdAt: string };
export type AgentRecord = { id: string; workspaceId: string; name: string; description: string; systemPrompt: string; enabled: boolean };
export type WorkflowRecord = { id: string; workspaceId: string; name: string; trigger: string; action: string; status: 'draft' | 'approval-required' | 'approved'; createdBy: string; createdAt: string };
export type AuditRecord = { id: string; workspaceId?: string; userId?: string; action: string; targetType?: string; targetId?: string; traceId?: string; createdAt: string };

type SqlClient = ReturnType<typeof postgres>;
let sql: SqlClient | null = null;

type AuthChallenge = { tokenHash:string; purpose:'password_reset'|'email_verification'; email:string; userId?:string; delivery:'email'|'owner_verified'; expiresAt:string; consumedAt?:string };
const authChallenges = new Map<string,AuthChallenge>();
const requestLimits = new Map<string, number>();
const memory = {
  users: new Map<string, UserRecord>(),
  workspaces: new Map<string, WorkspaceAccess>(),
  memberships: new Map<string, Role>(),
  conversations: new Map<string, ConversationRecord>(),
  messages: [] as MessageRecord[],
  knowledge: [] as KnowledgeRecord[],
  agents: [] as AgentRecord[],
  workflows: [] as WorkflowRecord[],
  audit: [] as AuditRecord[]
};

const now = () => new Date().toISOString();
const membershipKey = (userId: string, workspaceId: string) => `${userId}:${workspaceId}`;

export function storageMode() {
  return sql ? 'postgres' : 'memory';
}

export async function initStore() {
  const url = env('DATABASE_URL')?.trim();
  if (url) {
    sql = postgres(url, {
      max: Number(env('AIVY_DB_POOL_SIZE') || 5),
      prepare: env('AIVY_DB_PREPARE') !== 'false',
      idle_timeout: 20,
      connect_timeout: 15,
      ssl: env('DATABASE_SSL') === 'disable' ? false : 'require'
    });
    // Production schema changes are applied through versioned migrations only.
    // Startup verifies connectivity but never mutates database structure.
    await sql`select 1 as ready`;
  }
  if (env('AIVY_SKIP_BOOTSTRAP') !== 'true') await seedFoundation();
}

async function seedFoundation() {
  const ownerEmail = (env('AIVY_BOOTSTRAP_EMAIL') || 'admin@aivy.local').trim().toLowerCase();
  const ownerName = env('AIVY_BOOTSTRAP_NAME') || 'Aivy Owner';
  const passwordHash = env('AIVY_BOOTSTRAP_PASSWORD_HASH') || '';
  const owner: UserRecord = { id: 'user-owner', email: ownerEmail, name: ownerName, passwordHash, sessionVersion: 0 };
  const workspace: WorkspaceAccess = { id: 'ivs-core', organizationId: 'org-ivs', name: 'IVS Core Workspace', slug: 'ivs-core', role: 'owner' };

  if (sql) {
    await sql`insert into aivy_organizations (id,name,slug) values ('org-ivs','IVS JSC','ivs') on conflict (id) do nothing`;
    await sql`insert into aivy_workspaces (id,organization_id,name,slug) values (${workspace.id},${workspace.organizationId},${workspace.name},${workspace.slug}) on conflict (id) do nothing`;
    const existing = await sql<{ id: string }[]>`select id from aivy_users where email=${owner.email} limit 1`;
    const userId = existing[0]?.id || owner.id;
    if (!existing.length && passwordHash) {
      await sql`insert into aivy_users (id,email,name,password_hash) values (${userId},${owner.email},${owner.name},${passwordHash})`;
    }
    if (passwordHash) {
      await sql`insert into aivy_memberships (user_id,workspace_id,role) values (${userId},${workspace.id},'owner') on conflict (user_id,workspace_id) do update set role='owner'`;
    }
    const agents = foundationAgents(workspace.id);
    for (const agent of agents) {
      await sql`insert into aivy_agents (id,workspace_id,name,description,system_prompt,enabled) values (${agent.id},${agent.workspaceId},${agent.name},${agent.description},${agent.systemPrompt},${agent.enabled}) on conflict (id) do nothing`;
    }
  } else {
    if (passwordHash) memory.users.set(owner.email, owner);
    memory.workspaces.set(workspace.id, workspace);
    memory.memberships.set(membershipKey(owner.id, workspace.id), 'owner');
    if (!memory.agents.length) memory.agents.push(...foundationAgents(workspace.id));
  }
}

function foundationAgents(workspaceId: string): AgentRecord[] {
  return [
    { id: 'agent-ba', workspaceId, name: 'Business Analyst', description: 'Phân tích yêu cầu, workflow, acceptance criteria và control points.', systemPrompt: 'Act as a senior business analyst. Structure problem, requirements, workflow, controls, evidence and acceptance criteria.', enabled: true },
    { id: 'agent-product', workspaceId, name: 'Product Architect', description: 'Thiết kế sản phẩm, module map, architecture boundary và roadmap.', systemPrompt: 'Act as a product and solution architect. Optimize for maintainability, security, scalability and measurable outcomes.', enabled: true },
    { id: 'agent-education', workspaceId, name: 'Education Operations', description: 'Hỗ trợ quy trình đào tạo, vận hành trung tâm và nội dung học tập.', systemPrompt: 'Act as an education operations specialist. Keep recommendations practical, auditable and learner-centered.', enabled: true },
    { id: 'agent-ops', workspaceId, name: 'Operations Assistant', description: 'Chuẩn hóa SOP, checklist, báo cáo và quy trình vận hành.', systemPrompt: 'Act as an operations analyst. Produce concise SOPs, controls, handoffs and monitoring criteria.', enabled: true }
  ];
}

export async function getUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = email.trim().toLowerCase();
  if (sql) {
    const rows = await sql<{ id: string; email: string; name: string; password_hash: string; session_version: number }[]>`select id,email,name,password_hash,session_version from aivy_users where email=${normalized} limit 1`;
    const row = rows[0];
    return row ? { id: row.id, email: row.email, name: row.name, passwordHash: row.password_hash, sessionVersion: row.session_version } : null;
  }
  return memory.users.get(normalized) || null;
}

export async function getUserById(id: string): Promise<UserRecord | null> {
  if (sql) {
    const rows = await sql<{ id: string; email: string; name: string; password_hash: string; session_version: number }[]>`select id,email,name,password_hash,session_version from aivy_users where id=${id} limit 1`;
    const row = rows[0];
    return row ? { id: row.id, email: row.email, name: row.name, passwordHash: row.password_hash, sessionVersion: row.session_version } : null;
  }
  return [...memory.users.values()].find(x => x.id === id) || null;
}

export async function listWorkspaces(userId: string): Promise<WorkspaceAccess[]> {
  if (sql) {
    const rows = await sql<{ id:string; organization_id:string; name:string; slug:string; role:Role }[]>`
      select w.id,w.organization_id,w.name,w.slug,m.role
      from aivy_memberships m join aivy_workspaces w on w.id=m.workspace_id
      where m.user_id=${userId} order by w.name
    `;
    return rows.map(r => ({ id:r.id, organizationId:r.organization_id, name:r.name, slug:r.slug, role:r.role }));
  }
  return [...memory.workspaces.values()].filter(w => memory.memberships.has(membershipKey(userId,w.id))).map(w => ({...w, role: memory.memberships.get(membershipKey(userId,w.id))!}));
}

export async function getMembershipRole(userId: string, workspaceId: string): Promise<Role | null> {
  if (sql) {
    const rows = await sql<{ role:Role }[]>`select role from aivy_memberships where user_id=${userId} and workspace_id=${workspaceId} limit 1`;
    return rows[0]?.role || null;
  }
  return memory.memberships.get(membershipKey(userId,workspaceId)) || null;
}

export async function createConversation(workspaceId: string, userId: string, title: string): Promise<ConversationRecord> {
  const record: ConversationRecord = { id: randomUUID(), workspaceId, userId, title: title.slice(0,120) || 'New conversation', createdAt: now(), updatedAt: now() };
  if (sql) {
    const rows = await sql<{ created_at:string; updated_at:string }[]>`insert into aivy_conversations (id,workspace_id,user_id,title) values (${record.id},${workspaceId},${userId},${record.title}) returning created_at,updated_at`;
    record.createdAt = new Date(rows[0]!.created_at).toISOString(); record.updatedAt = new Date(rows[0]!.updated_at).toISOString();
  } else memory.conversations.set(record.id, record);
  return record;
}

export async function listConversations(workspaceId: string, userId: string): Promise<ConversationRecord[]> {
  if (sql) {
    const rows = await sql<{ id:string; workspace_id:string; user_id:string; title:string; created_at:string; updated_at:string }[]>`select * from aivy_conversations where workspace_id=${workspaceId} and user_id=${userId} order by updated_at desc limit 50`;
    return rows.map(r => ({ id:r.id, workspaceId:r.workspace_id, userId:r.user_id, title:r.title, createdAt:new Date(r.created_at).toISOString(), updatedAt:new Date(r.updated_at).toISOString() }));
  }
  return [...memory.conversations.values()].filter(x=>x.workspaceId===workspaceId&&x.userId===userId).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
}

export async function addMessage(conversationId: string, role: 'user'|'assistant', content: string, traceId?: string) {
  const record: MessageRecord = { id: randomUUID(), conversationId, role, content, traceId, createdAt: now() };
  if (sql) {
    await sql`insert into aivy_messages (id,conversation_id,role,content,trace_id) values (${record.id},${conversationId},${role},${content},${traceId || null})`;
    await sql`update aivy_conversations set updated_at=now() where id=${conversationId}`;
  } else {
    memory.messages.push(record);
    const c=memory.conversations.get(conversationId); if(c){c.updatedAt=now();memory.conversations.set(c.id,c);}
  }
  return record;
}

export async function listMessages(conversationId: string): Promise<MessageRecord[]> {
  if (sql) {
    const rows = await sql<{ id:string; conversation_id:string; role:'user'|'assistant'; content:string; trace_id:string|null; created_at:string }[]>`select * from aivy_messages where conversation_id=${conversationId} order by created_at asc limit 200`;
    return rows.map(r=>({id:r.id,conversationId:r.conversation_id,role:r.role,content:r.content,traceId:r.trace_id||undefined,createdAt:new Date(r.created_at).toISOString()}));
  }
  return memory.messages.filter(x=>x.conversationId===conversationId);
}

export async function addKnowledge(workspaceId:string,userId:string,title:string,content:string,sourceType='note'):Promise<KnowledgeRecord>{
  const record:KnowledgeRecord={id:randomUUID(),workspaceId,title:title.slice(0,160),content:content.slice(0,120000),sourceType,createdBy:userId,createdAt:now()};
  if(sql){const rows=await sql<{created_at:string}[]>`insert into aivy_knowledge_sources (id,workspace_id,title,content,source_type,created_by) values (${record.id},${workspaceId},${record.title},${record.content},${sourceType},${userId}) returning created_at`;record.createdAt=new Date(rows[0]!.created_at).toISOString();}
  else memory.knowledge.push(record);
  return record;
}

export async function listKnowledge(workspaceId:string):Promise<KnowledgeRecord[]>{
  if(sql){const rows=await sql<{id:string;workspace_id:string;title:string;content:string;source_type:string;created_by:string;created_at:string}[]>`select * from aivy_knowledge_sources where workspace_id=${workspaceId} order by created_at desc limit 200`;return rows.map(r=>({id:r.id,workspaceId:r.workspace_id,title:r.title,content:r.content,sourceType:r.source_type,createdBy:r.created_by,createdAt:new Date(r.created_at).toISOString()}));}
  return memory.knowledge.filter(x=>x.workspaceId===workspaceId).slice().reverse();
}

export async function retrieveKnowledge(workspaceId:string,query:string,limit=4):Promise<KnowledgeRecord[]>{
  const items=await listKnowledge(workspaceId); const q=tokenize(query); if(!q.size) return [];
  return items.map(item=>{const t=tokenize(`${item.title} ${item.content}`);let score=0;for(const token of q)if(t.has(token))score++;return {item,score};}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,limit).map(x=>x.item);
}

function tokenize(value:string){return new Set((value.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)||[]).slice(0,500));}

export async function listAgents(workspaceId:string):Promise<AgentRecord[]>{
  if(sql){const rows=await sql<{id:string;workspace_id:string;name:string;description:string;system_prompt:string;enabled:boolean}[]>`select * from aivy_agents where workspace_id=${workspaceId} order by name`;return rows.map(r=>({id:r.id,workspaceId:r.workspace_id,name:r.name,description:r.description,systemPrompt:r.system_prompt,enabled:r.enabled}));}
  return memory.agents.filter(x=>x.workspaceId===workspaceId);
}

export async function getAgent(workspaceId:string,agentId?:string):Promise<AgentRecord|null>{if(!agentId)return null;return (await listAgents(workspaceId)).find(x=>x.id===agentId&&x.enabled)||null;}

export async function listWorkflows(workspaceId:string):Promise<WorkflowRecord[]>{
  if(sql){const rows=await sql<{id:string;workspace_id:string;name:string;trigger_text:string;action_text:string;status:WorkflowRecord['status'];created_by:string;created_at:string}[]>`select * from aivy_workflows where workspace_id=${workspaceId} order by created_at desc`;return rows.map(r=>({id:r.id,workspaceId:r.workspace_id,name:r.name,trigger:r.trigger_text,action:r.action_text,status:r.status,createdBy:r.created_by,createdAt:new Date(r.created_at).toISOString()}));}
  return memory.workflows.filter(x=>x.workspaceId===workspaceId).slice().reverse();
}

export async function createWorkflow(workspaceId:string,userId:string,name:string,trigger:string,action:string):Promise<WorkflowRecord>{
  const record:WorkflowRecord={id:randomUUID(),workspaceId,name:name.slice(0,160),trigger:trigger.slice(0,2000),action:action.slice(0,4000),status:'approval-required',createdBy:userId,createdAt:now()};
  if(sql){const rows=await sql<{created_at:string}[]>`insert into aivy_workflows (id,workspace_id,name,trigger_text,action_text,status,created_by) values (${record.id},${workspaceId},${record.name},${record.trigger},${record.action},${record.status},${userId}) returning created_at`;record.createdAt=new Date(rows[0]!.created_at).toISOString();}
  else memory.workflows.push(record); return record;
}

export async function approveWorkflow(workspaceId:string,id:string):Promise<WorkflowRecord|null>{
  if(sql){const rows=await sql<{id:string;workspace_id:string;name:string;trigger_text:string;action_text:string;status:WorkflowRecord['status'];created_by:string;created_at:string}[]>`update aivy_workflows set status='approved' where id=${id} and workspace_id=${workspaceId} returning *`;const r=rows[0];return r?{id:r.id,workspaceId:r.workspace_id,name:r.name,trigger:r.trigger_text,action:r.action_text,status:r.status,createdBy:r.created_by,createdAt:new Date(r.created_at).toISOString()}:null;}
  const item=memory.workflows.find(x=>x.id===id&&x.workspaceId===workspaceId);if(!item)return null;item.status='approved';return item;
}

export async function writeAudit(input:Omit<AuditRecord,'id'|'createdAt'>){const record:AuditRecord={id:randomUUID(),createdAt:now(),...input};if(sql)await sql`insert into aivy_audit_events (id,workspace_id,user_id,action,target_type,target_id,trace_id) values (${record.id},${record.workspaceId||null},${record.userId||null},${record.action},${record.targetType||null},${record.targetId||null},${record.traceId||null})`;else memory.audit.push(record);return record;}

export async function listAudit(workspaceId:string):Promise<AuditRecord[]>{if(sql){const rows=await sql<{id:string;workspace_id:string|null;user_id:string|null;action:string;target_type:string|null;target_id:string|null;trace_id:string|null;created_at:string}[]>`select * from aivy_audit_events where workspace_id=${workspaceId} order by created_at desc limit 200`;return rows.map(r=>({id:r.id,workspaceId:r.workspace_id||undefined,userId:r.user_id||undefined,action:r.action,targetType:r.target_type||undefined,targetId:r.target_id||undefined,traceId:r.trace_id||undefined,createdAt:new Date(r.created_at).toISOString()}));}return memory.audit.filter(x=>x.workspaceId===workspaceId).slice().reverse().slice(0,200);}

// PostgreSQL UPSERT serializes concurrent requests, including separate edge instances.
export async function consumeLimit(scope: string, keyHash: string, windowSeconds: number, limit: number): Promise<boolean> {
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  if (sql) {
    const rows = await sql<{count:number}[]>`insert into aivy_request_limits (scope,key_hash,bucket,count)
      values (${scope},${keyHash},${bucket},1)
      on conflict (scope,key_hash,bucket) do update set count=aivy_request_limits.count+1
      where aivy_request_limits.count < ${limit}
      returning count`;
    return rows.length > 0;
  }
  const key = scope+':'+keyHash+':'+bucket;
  const count=requestLimits.get(key)||0;
  if(count>=limit)return false;
  if(requestLimits.size>10000)requestLimits.clear();
  requestLimits.set(key,count+1);return true;
}


export async function createAuthChallenge(challenge: AuthChallenge) {
  if (sql) {
    await sql`insert into aivy_auth_challenges(token_hash,purpose,user_id,email,delivery_channel,expires_at)
      values (${challenge.tokenHash},${challenge.purpose},${challenge.userId||null},${challenge.email},${challenge.delivery},${challenge.expiresAt})`;
  } else authChallenges.set(challenge.tokenHash,challenge);
}
export async function resetPasswordWithToken(tokenHash:string, makePasswordHash:()=>string):Promise<boolean> {
  if (sql) return await sql.begin(async tx => {
    const [candidate] = await tx<{user_id:string}[]>`select user_id from aivy_auth_challenges where token_hash=${tokenHash}
      and purpose='password_reset' and consumed_at is null and expires_at>now()`;
    if (!candidate?.user_id) return false;
    // Lock the user before consuming any token: two different valid reset links cannot race.
    const [user] = await tx<{id:string;email:string}[]>`select id,email from aivy_users where id=${candidate.user_id} for update`;
    if (!user) return false;
    const [challenge] = await tx<{delivery_channel:string}[]>`update aivy_auth_challenges set consumed_at=now()
      where token_hash=${tokenHash} and purpose='password_reset' and user_id=${user.id} and email=${user.email}
      and consumed_at is null and expires_at>now() returning delivery_channel`;
    if(!challenge)return false;
    await tx`update aivy_users set password_hash=${makePasswordHash()},session_version=session_version+1,
      email_verified_at=case when ${challenge.delivery_channel}='email' then coalesce(email_verified_at,now()) else email_verified_at end where id=${user.id}`;
    await tx`update aivy_auth_challenges set consumed_at=now() where user_id=${user.id} and purpose='password_reset' and consumed_at is null`;
    await tx`insert into aivy_audit_events(id,user_id,action,target_type,target_id) values (${randomUUID()},${user.id},'auth.password.reset','user',${user.id})`;
    return true;
  });
  const challenge=authChallenges.get(tokenHash);
  if(!challenge||challenge.purpose!=='password_reset'||challenge.consumedAt||Date.parse(challenge.expiresAt)<=Date.now())return false;
  const user=memory.users.get(challenge.email);
  if(!user||user.id!==challenge.userId)return false;
  user.passwordHash=makePasswordHash();user.sessionVersion++;
  for(const item of authChallenges.values())if(item.userId===user.id&&item.purpose==='password_reset')item.consumedAt=now();
  await writeAudit({userId:user.id,action:'auth.password.reset',targetType:'user',targetId:user.id});
  return true;
}
