-- Aivy Platform core persistence schema
-- Designed for server-side DATABASE_URL access. Browser clients do not query these tables directly.

create table if not exists public.aivy_users (
  id text primary key,
  email text unique not null,
  name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.aivy_organizations (
  id text primary key,
  name text not null,
  slug text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.aivy_workspaces (
  id text primary key,
  organization_id text not null references public.aivy_organizations(id),
  name text not null,
  slug text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.aivy_memberships (
  user_id text not null references public.aivy_users(id),
  workspace_id text not null references public.aivy_workspaces(id),
  role text not null check (role in ('owner','admin','member','viewer')),
  primary key (user_id, workspace_id)
);

create table if not exists public.aivy_conversations (
  id text primary key,
  workspace_id text not null references public.aivy_workspaces(id),
  user_id text not null references public.aivy_users(id),
  title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.aivy_messages (
  id text primary key,
  conversation_id text not null references public.aivy_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  trace_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.aivy_knowledge_sources (
  id text primary key,
  workspace_id text not null references public.aivy_workspaces(id),
  title text not null,
  content text not null,
  source_type text not null,
  created_by text not null references public.aivy_users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.aivy_agents (
  id text primary key,
  workspace_id text not null references public.aivy_workspaces(id),
  name text not null,
  description text not null,
  system_prompt text not null,
  enabled boolean not null default true
);

create table if not exists public.aivy_workflows (
  id text primary key,
  workspace_id text not null references public.aivy_workspaces(id),
  name text not null,
  trigger_text text not null,
  action_text text not null,
  status text not null check (status in ('draft','approval-required','approved')),
  created_by text not null references public.aivy_users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.aivy_audit_events (
  id text primary key,
  workspace_id text,
  user_id text,
  action text not null,
  target_type text,
  target_id text,
  trace_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_aivy_messages_conversation on public.aivy_messages(conversation_id, created_at);
create index if not exists idx_aivy_conversations_workspace_user on public.aivy_conversations(workspace_id, user_id, updated_at desc);
create index if not exists idx_aivy_knowledge_workspace on public.aivy_knowledge_sources(workspace_id, created_at desc);
create index if not exists idx_aivy_agents_workspace on public.aivy_agents(workspace_id, enabled);
create index if not exists idx_aivy_workflows_workspace on public.aivy_workflows(workspace_id, created_at desc);
create index if not exists idx_aivy_audit_workspace on public.aivy_audit_events(workspace_id, created_at desc);

-- Defense in depth: Aivy accesses persistence from the server through DATABASE_URL.
-- Do not expose these tables to Supabase anon/authenticated roles.
revoke all on table public.aivy_users from anon, authenticated;
revoke all on table public.aivy_organizations from anon, authenticated;
revoke all on table public.aivy_workspaces from anon, authenticated;
revoke all on table public.aivy_memberships from anon, authenticated;
revoke all on table public.aivy_conversations from anon, authenticated;
revoke all on table public.aivy_messages from anon, authenticated;
revoke all on table public.aivy_knowledge_sources from anon, authenticated;
revoke all on table public.aivy_agents from anon, authenticated;
revoke all on table public.aivy_workflows from anon, authenticated;
revoke all on table public.aivy_audit_events from anon, authenticated;
