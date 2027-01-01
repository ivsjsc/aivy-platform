# Deployment

## Current target topology, no Railway subscription
- Web: Cloudflare Pages, custom domain `aivy.ivstech.store`.
- API: Supabase Edge Function `aivy-gateway` in the existing Aivy Platform project.
- Database: existing Supabase PostgreSQL schema; do not create another project or reset database.
- Browser requests `/v1/*` and `/health` on the same origin. Pages Functions forward these routes to the gateway and preserve HTTP-only cookies. Do not set a cross-site `VITE_AIVY_API_URL` in production.
- `railway.toml` is retained only as a legacy rollback/configuration reference.

## API
1. Verify the project is active; review schema and existing data.
2. Apply `003_aivy_edge_runtime.sql` once through the approved migration workflow. It adds a restricted runtime role (no ownership or RLS bypass), a quota table, and Aivy-only Vault credentials. Existing logins, password hashes and domain data are unchanged.
3. At repo root, `npm ci --include=dev --no-audit --no-fund && npm run build:edge`.
4. Deploy `supabase/functions/aivy-gateway` with Supabase CLI or Management API. The generated app bundle comes from the Fastify service, not a duplicate implementation. Configure JWT gateway validation off **only for this function** because the API verifies its own signed session and workspace access.
5. Edge bootstrap reads only the Aivy-specific Vault secrets using the Supabase-provided bootstrap URL; ordinary API queries use the restricted database role and fail closed if database or session configuration is unavailable. Override with dedicated `AIVY_DATABASE_URL` and `AIVY_SESSION_SECRET` Edge secrets if preferred. Secret values must never be committed.
6. Configure one real AI provider's key in Edge secrets (OpenAI, Gemini or Anthropic), optionally set `AIVY_AI_PROVIDER`, model and `AIVY_CHAT_DAILY_LIMIT` (default 30/user/day). Without a real provider configured, production returns honest 503 for chat rather than a simulated response. Registration is closed in production by default to control abuse; set `AIVY_ALLOW_REGISTRATION=true` only when public signup is approved. Existing accounts may sign in; session tokens issued by the previous hosting secret may require signing in again.

## Cloudflare Pages
- Connect the root repository to the existing Pages project.
- Build: `npm ci --include=dev --no-audit --no-fund && npm run build -w @aivy/contracts && npm run build -w @aivy/web`
- Output: `apps/web/dist`
- The root `functions/` directory supplies `/v1/*` and `/health`. Leave `VITE_AIVY_API_URL` unset; configure the public `AIVY_EDGE_URL` binding only when using a different gateway endpoint.
- Point the custom domain at the Pages project using its verified custom-domain setup; do not change unrelated DNS records.
- Confirm `/health` returns JSON with PostgreSQL storage, `/v1/auth/me` returns 401 before login, and account login/knowledge/chat tests work through the custom domain. An ACTIVE function alone does not prove production readiness.

## Local / CI
- `npm ci`, `npm run typecheck`, `npm run build`, `npm run build:edge`
- `node scripts/test-edge.mjs` (Deno installed)
- The local test uses a disposable in-memory workspace and explicit demo mode, never provider credits or production data.
- Native deployment remains available with the Dockerfile and a dedicated PostgreSQL runtime URL; use a separate staging environment for test data.

## Operations
- Monitor Supabase free tier usage, inactivity pausing, gateway invocation quota, provider usage and errors. Optional provider API costs are separate from hosting.
- Rate buckets may be pruned periodically by an administrator after retention review; don't truncate or delete business records.
- To roll back the deployment, point the frontend to the last verified backend; retain the existing database and old runtime identity. Do not drop tables or revoke the old runtime role.

## Password recovery and verified registration
- Existing custom Aivy accounts are retained. Migration `004_aivy_auth_recovery.sql` adds per-user session versions and a private challenge table with RLS. Apply it before deploying the refreshed Edge bundle.
- Reset/verification links use cryptographically random 32-byte tokens, SHA-256 digests in PostgreSQL, 20-minute expiration, one-time consumption, and a fragment rather than a URL query. Reset updates the password hash, increments the user's session version and consumes all outstanding reset links atomically. It never changes workspace membership.
- `AIVY_EMAIL_API_KEY` and `AIVY_EMAIL_FROM` are server-side Edge secrets for the verified Resend sending identity. Set `AIVY_PUBLIC_ORIGIN` to the active, verified Aivy frontend; currently `https://aivy-platform.pages.dev`. Test email delivery before enabling `AIVY_ALLOW_REGISTRATION=true`. Never put provider keys in browser or Git.
- Email endpoints return the same result for eligible and unknown recipients, and rate limits are persistent. Registration requires an unexpired, unused email verification token bound to the submitted email; no workspace membership is inherited from an existing IVS account.
- Without configured email delivery, recovery UI explains that the administrator must provide a one-time link. An authorized operator may issue a digest-only `owner_verified` password-reset challenge for an independently verified account owner. Never send the token to a third party or reveal it in logs, SQL results, source control, or public messages. A manual recovery link does not mark the email as verified.
- AI usage is capped persistently by account (default 30 chat requests per UTC day; configure `AIVY_CHAT_DAILY_LIMIT`). Do not open public registration until the mail sender and provider budget are verified.
