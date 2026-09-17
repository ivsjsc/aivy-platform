# Aivy Platform Architecture

## Product boundary
Aivy is a platform layer, not a single chatbot. It combines AI assistance, workspace knowledge and governed workflow execution for IVS products and partner workspaces.

## Core model
`Organization → Workspace → Membership → Role`

All mutable data belongs to a workspace. Roles begin with owner/admin/member/viewer. The API, not the browser, becomes the enforcement boundary.

## Runtime
`Web → Aivy API → Policy → Retrieval → Model Router → Agent/Tool Runtime → Approval → Audit`

### Rules
1. Provider credentials stay server-side.
2. Retrieval is workspace-scoped.
3. Tool calls are allow-listed and checked against membership/policy.
4. Consequential external actions require approval by default.
5. Every AI/tool run emits a trace/audit identity.
6. Model providers are replaceable behind one gateway contract.

## Delivery order
1. Foundation shell, AI Gateway, provider abstraction, CI/deploy.
2. Identity/session verification + workspace RBAC.
3. Persistent conversations + audit store.
4. Knowledge ingestion, chunking, embeddings, retrieval, citations.
5. Agent registry + tool permissions.
6. Workflow engine + approval inbox + connectors.
