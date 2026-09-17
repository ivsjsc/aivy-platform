export type Role = 'owner' | 'admin' | 'member' | 'viewer';
export type WorkspacePlan = 'internal' | 'partner' | 'saas';
export type SourceKind = 'file' | 'drive' | 'website' | 'database' | 'note' | 'api';
export type WorkflowRunStatus = 'draft' | 'active' | 'paused' | 'failed';
export type AgentStatus = 'draft' | 'ready' | 'disabled';

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  plan: WorkspacePlan;
  createdAt: string;
}

export interface KnowledgeSource {
  id: string;
  workspaceId: string;
  name: string;
  kind: SourceKind;
  status: 'ready' | 'indexing' | 'error';
  updatedAt: string;
  chunks?: number;
}

export interface AgentDefinition {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  status: AgentStatus;
  approvalMode: 'suggest' | 'draft' | 'approval-required';
}

export interface WorkflowDefinition {
  id: string;
  workspaceId: string;
  name: string;
  status: WorkflowRunStatus;
  trigger: string;
  steps: string[];
}

export interface ChatRequest {
  workspaceId: string;
  message: string;
  conversationId?: string;
  agentId?: string;
}

export interface ChatCitation {
  sourceId: string;
  title: string;
  excerpt?: string;
}

export interface ChatResponse {
  answer: string;
  mode: 'demo' | 'provider';
  citations: ChatCitation[];
  traceId: string;
}
