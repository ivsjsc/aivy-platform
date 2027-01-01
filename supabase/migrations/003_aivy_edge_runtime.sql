-- Additive migration; does not modify or rotate the existing aivy_app login,
-- existing users, passwords, workspaces, or conversation records.
do $$
declare
  runtime_password text;
  t text;
begin
  if not exists (select 1 from pg_roles where rolname='aivy_edge_runtime') then
    if exists(select 1 from vault.secrets where name='aivy_edge_database_password_v1') then
      raise exception 'Unexpected existing Aivy Edge credential; reconcile before provisioning';
    end if;
    runtime_password := gen_random_uuid()::text || gen_random_uuid()::text;
    execute format('create role aivy_edge_runtime login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password %L',runtime_password);
    perform vault.create_secret(runtime_password,'aivy_edge_database_password_v1','Scoped Aivy Edge database login');
  elsif not exists(select 1 from vault.secrets where name='aivy_edge_database_password_v1') then
    raise exception 'Existing Aivy Edge role has no credential in Vault';
  end if;
  if not exists(select 1 from vault.secrets where name='aivy_edge_session_secret_v1') then
    perform vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text,'aivy_edge_session_secret_v1','Aivy Edge HMAC session key');
  end if;
  grant connect on database postgres to aivy_edge_runtime;
  grant usage on schema public to aivy_edge_runtime;
  foreach t in array array[
    'aivy_users','aivy_organizations','aivy_workspaces','aivy_memberships','aivy_conversations',
    'aivy_messages','aivy_knowledge_sources','aivy_agents','aivy_workflows','aivy_audit_events'
  ] loop
    execute format('grant select on public.%I to aivy_edge_runtime',t);
    if t <> 'aivy_agents' then execute format('grant insert on public.%I to aivy_edge_runtime',t); end if;
    if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname='aivy_edge_runtime_access') then
      execute format('create policy aivy_edge_runtime_access on public.%I for all to aivy_edge_runtime using (true) with check (true)',t);
    end if;
  end loop;
  grant update on public.aivy_conversations,public.aivy_workflows to aivy_edge_runtime;
end $$;

create table if not exists public.aivy_request_limits (
  scope text not null,
  key_hash text not null,
  bucket bigint not null,
  count integer not null check (count > 0),
  primary key(scope,key_hash,bucket)
);
alter table public.aivy_request_limits enable row level security;
revoke all on public.aivy_request_limits from anon,authenticated;
grant select,insert,update on public.aivy_request_limits to aivy_edge_runtime,aivy_app;
do $$ begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='aivy_request_limits' and policyname='aivy_backend_limits') then
    create policy aivy_backend_limits on public.aivy_request_limits for all to aivy_edge_runtime,aivy_app using (true) with check (true);
  end if;
end $$;
