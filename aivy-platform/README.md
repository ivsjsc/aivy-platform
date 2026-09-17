# Aivy Platform

Phase 0 application scaffold for **AI Assistant + Knowledge Workspace + Workflow Automation**.

## What is implemented
- Responsive Aivy workspace shell (desktop + mobile)
- Dashboard / Aivy Chat / Knowledge / Agents / Workflows / Integrations / Admin
- Workspace-aware shared domain contracts
- Server-side AI Gateway boundary with deterministic demo provider
- Health endpoint and chat endpoint
- Baseline governance concepts: RBAC, approval mode, audit trace
- CI workflow for typecheck + build

## Local run
```bash
cp .env.example .env
npm install
npm run dev:api
# in a second terminal
npm run dev:web
```

Web: http://localhost:5173  
API health: http://localhost:8787/health

## Important
Phase 0 does **not** connect a real LLM, vector database, Firebase/Auth, Drive or Gmail yet. These are intentionally behind provider/repository boundaries so infrastructure choices can be made without rewriting the UI.

## Current repository state
This folder is a clean product scaffold. It is not tied to any existing Aivy sub-product repository.

## Next implementation slices
1. Identity + organization/workspace + RBAC
2. Persistent conversations + audit events
3. File upload / connector ingestion pipeline
4. Embeddings + vector retrieval + citations
5. Real model provider adapter behind API
6. Agent registry + tool permissions
7. Workflow runtime + approval inbox
8. Production deployment + observability + cost controls

See `docs/ARCHITECTURE.md`.
