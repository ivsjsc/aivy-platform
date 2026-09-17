# Aivy Platform

Aivy Platform is the shared AI foundation for the IVS ecosystem: **AI Assistant + Knowledge Workspace + Workflow Automation**.

## Product direction
- Multi-tenant: Organization → Workspace → Membership/RBAC
- Server-side AI Gateway; provider credentials never live in the browser
- Knowledge ingestion + retrieval with citations
- Agent registry + tool permissions
- Workflow runtime + approval gate + audit trail
- Provider abstraction for OpenAI / Gemini / Claude and future models

## Repository layout
- `apps/web` — React + TypeScript + Vite workspace UI
- `apps/api` — Fastify API / AI Gateway
- `packages/contracts` — shared domain contracts
- `docs` — architecture and rollout notes

## Phase 1
The initial delivery establishes the workspace shell, AI Gateway boundary, domain contracts, governance baseline, CI and deploy configuration. Real provider credentials, persistent storage and external connectors are added behind the defined boundaries rather than embedded into the UI.

## Security baseline
- No AI keys in frontend code
- Workspace context is mandatory for AI calls
- External actions are approval-oriented by default
- Trace IDs are emitted for auditable AI requests

© 2026 IVS JSC
