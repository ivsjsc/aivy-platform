export type Role = 'owner' | 'admin' | 'member' | 'viewer';
export type ProviderName = 'demo' | 'openai' | 'gemini' | 'anthropic';
export type ApprovalMode = 'suggest' | 'draft' | 'approval-required';

export interface Organization { id: string; name: string; slug: string; }
export interface Workspace { id: string; organizationId: string; name: string; slug: string; }
export interface Membership { userId: string; workspaceId: string; role: Role; }
export interface ChatRequest { workspaceId: string; message: string; conversationId?: string; agentId?: string; }
export interface ChatCitation { sourceId: string; title: string; excerpt?: string; }
export interface ChatResponse { answer: string; mode: 'demo' | 'provider'; citations: ChatCitation[]; traceId: string; }
export interface PlatformMeta { platform: string; architecture: string; capabilities: string[]; approvalDefault: string; }
