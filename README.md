# Aivy Platform

Aivy Platform is the shared AI foundation for the IVS ecosystem: **AI Assistant + Knowledge Workspace + Workflow Automation**.

## Trace a workspace request

Read the [Fastify entry point](apps/api/src/index.ts) alongside [identity handling](apps/api/src/auth.ts) and [storage](apps/api/src/store.ts). For any new AI feature, trace which account owns the request, which workspace supplies context and where the result is saved. Check access again after switching workspaces.

## Foundation implemented
- Multi-tenant domain: Organization → Workspace → Membership/RBAC
- Responsive workspace UI: Dashboard, Chat, Knowledge, Agents, Workflows, Integrations, Governance
- Server-side AI Gateway with demo/OpenAI/Gemini/Anthropic adapters
- Workspace context required for chat calls
- Approval-first external action model and trace IDs
- CI: typecheck + build
- Supabase Edge API deployed from the same Fastify source
- Cloudflare Pages same-origin API proxy and SPA fallback

## Target deployment
- Web: Cloudflare Pages
- API / AI Gateway: Supabase Edge Functions (Railway is now legacy)

## Local
```bash
cp .env.example .env
npm ci
npm run dev:api
# second terminal
npm run dev:web
```

Web: `http://localhost:5173`  
API: `http://localhost:8787/health`

## Security baseline
Provider secrets live only on the API service. The initial production gate is real identity/session verification, workspace RBAC enforcement, persistent audit events, rate limits and cost controls.

See `docs/ARCHITECTURE.md` and `docs/DEPLOYMENT.md`.
