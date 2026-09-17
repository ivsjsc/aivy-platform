# Aivy Platform — Architecture v0.1

## Product definition
Aivy Platform is a workspace-centric AI platform with three primary product capabilities:
1. AI Assistant / Agent runtime
2. Knowledge Workspace
3. Workflow Automation

Governance is a mandatory cross-cutting layer, not an optional admin feature.

## System boundaries

```text
User / Staff / Partner
        |
        v
   Aivy Web App
        |
        v
     API Gateway
        |
  +-----+----------------------+------------------+
  |                            |                  |
Conversation Context     Knowledge Retrieval   Tool Registry
  |                            |                  |
  +---------------> Agent Runtime <--------------+
                         |
                    Policy Engine
                         |
               Approval / Audit / Usage
                         |
                 External Providers
```

## Multi-tenant target
Data must be scoped by `organizationId` and `workspaceId` before production persistence is introduced. Do not use global collections without tenant keys.

## Phase 0 decisions
- Frontend: React + TypeScript + Vite
- API: Node.js + Fastify + TypeScript
- Contracts: shared TypeScript package
- AI provider: demo adapter only in Phase 0
- AI/provider secrets: server side only
- Primary interaction model: workspace-centric
- Default action policy: suggest/draft; production external actions require approval
- Audit `traceId` included in AI response contract from day one

## Planned persistence boundary
The scaffold intentionally does not lock the product into a database yet. Production implementation must define repositories for:
- organizations
- workspaces
- memberships
- conversations/messages
- knowledgeSources/documents/chunks
- agents
- workflows/runs
- toolConnections
- approvals
- auditEvents
- usageEvents

## RAG pipeline target
`source -> fetch/upload -> parse -> normalize -> chunk -> embed -> index -> retrieve -> rerank -> cite`

Each retrieved chunk must retain at minimum:
- organizationId
- workspaceId
- sourceId
- documentId
- title
- source locator
- chunk locator
- content hash
- permission metadata
- indexing version

## Agent execution target
`request -> classify intent -> retrieve context -> select tool -> policy check -> model call -> approval gate -> execute -> audit`

## Non-negotiable controls
- No provider API key in browser builds.
- Tenant and workspace authorization on every data/tool boundary.
- External write actions are deny-by-default until tool scopes are configured.
- Approval is separate from execution identity.
- Audit records capture actor, workspace, intent, inputs digest, tool, decision, result and trace.
- Uploaded/connected sources need explicit retention/deletion behavior.
