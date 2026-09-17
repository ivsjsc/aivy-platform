# Deployment

## Target topology
- Web: Cloudflare Pages
- API / AI Gateway: Railway

## Railway API
Build from repository root because npm workspaces resolve `@aivy/contracts` there.

Build command:
`npm install --no-audit --no-fund && npm run build -w @aivy/contracts && npm run build -w @aivy/api`

Start command:
`npm run start -w @aivy/api`

Healthcheck: `/health`

Initial env: `AIVY_AI_PROVIDER=demo`. Provider keys are added only as Railway secrets.

## Cloudflare Pages
Root: repository root  
Build: `npm install --no-audit --no-fund && npm run build -w @aivy/contracts && npm run build -w @aivy/web`  
Output: `apps/web/dist`  
Env: `VITE_AIVY_API_URL=https://<railway-api-domain>`

SPA fallback is included at `apps/web/public/_redirects`.

## Production gate
Before enabling real users: verify auth sessions in API, enforce membership/RBAC, persist audits, add rate limits, set exact CORS origin and enforce provider budgets.
