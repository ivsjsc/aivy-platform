-- Existing accounts remain valid; password recovery invalidates only that user's old sessions.
alter table public.aivy_users add column if not exists session_version integer not null default 0 check(session_version >= 0);
alter table public.aivy_users add column if not exists email_verified_at timestamptz;
create table if not exists public.aivy_auth_challenges (
  token_hash text primary key check(length(token_hash) = 64),
  purpose text not null check(purpose in ('password_reset','email_verification')),
  user_id text references public.aivy_users(id) on delete cascade,
  email text not null,
  delivery_channel text not null check(delivery_channel in ('email','owner_verified')),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  check((purpose='password_reset' and user_id is not null) or (purpose='email_verification' and user_id is null and delivery_channel='email'))
);
create index if not exists idx_aivy_auth_challenges_user on public.aivy_auth_challenges(user_id,purpose,expires_at);
alter table public.aivy_auth_challenges enable row level security;
revoke all on public.aivy_auth_challenges from anon, authenticated;
grant select,insert,update on public.aivy_auth_challenges to aivy_edge_runtime,aivy_app;
grant update(password_hash,session_version,email_verified_at) on public.aivy_users to aivy_edge_runtime;
do $$ begin
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='aivy_auth_challenges' and policyname='aivy_auth_backend_access') then
    create policy aivy_auth_backend_access on public.aivy_auth_challenges for all to aivy_edge_runtime,aivy_app using (true) with check (true);
  end if;
end $$;
