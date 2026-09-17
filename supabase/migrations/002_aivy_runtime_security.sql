-- Aivy Platform runtime security boundary
-- The runtime password is provisioned out-of-band as a hosting secret and must never be committed.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'aivy_app') then
    create role aivy_app login;
  else
    alter role aivy_app login;
  end if;
end $$;

grant connect on database postgres to aivy_app;
grant usage on schema public to aivy_app;
revoke create on schema public from aivy_app;

grant select, insert, update, delete on table
  public.aivy_users,
  public.aivy_organizations,
  public.aivy_workspaces,
  public.aivy_memberships,
  public.aivy_conversations,
  public.aivy_messages,
  public.aivy_knowledge_sources,
  public.aivy_agents,
  public.aivy_workflows,
  public.aivy_audit_events
to aivy_app;

alter table public.aivy_users enable row level security;
alter table public.aivy_organizations enable row level security;
alter table public.aivy_workspaces enable row level security;
alter table public.aivy_memberships enable row level security;
alter table public.aivy_conversations enable row level security;
alter table public.aivy_messages enable row level security;
alter table public.aivy_knowledge_sources enable row level security;
alter table public.aivy_agents enable row level security;
alter table public.aivy_workflows enable row level security;
alter table public.aivy_audit_events enable row level security;

drop policy if exists aivy_backend_all on public.aivy_users;
create policy aivy_backend_all on public.aivy_users for all to aivy_app using (true) with check (true);
drop policy if exists aivy_backend_all on public.aivy_organizations;
create policy aivy_backend_all on public.aivy_organizations for all to aivy_app using (true) with check (true);
drop policy if exists aivy_backend_all on public.aivy_workspaces;
create policy aivy_backend_all on public.aivy_workspaces for all to aivy_app using (true) with check (true);
drop policy if exists aivy_backend_all on public.aivy_memberships;
create policy aivy_backend_all on public.aivy_memberships for all to aivy_app using (true) with check (true);
drop policy if exists aivy_backend_all on public.aivy_conversations;
create policy aivy_backend_all on public.aivy_conversations for all to aivy_app using (true) with check (true);
drop policy if exists aivy_backend_all on public.aivy_messages;
create policy aivy_backend_all on public.aivy_messages for all to aivy_app using (true) with check (true);
drop policy if exists aivy_backend_all on public.aivy_knowledge_sources;
create policy aivy_backend_all on public.aivy_knowledge_sources for all to aivy_app using (true) with check (true);
drop policy if exists aivy_backend_all on public.aivy_agents;
create policy aivy_backend_all on public.aivy_agents for all to aivy_app using (true) with check (true);
drop policy if exists aivy_backend_all on public.aivy_workflows;
create policy aivy_backend_all on public.aivy_workflows for all to aivy_app using (true) with check (true);
drop policy if exists aivy_backend_all on public.aivy_audit_events;
create policy aivy_backend_all on public.aivy_audit_events for all to aivy_app using (true) with check (true);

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
