export type Role = 'owner' | 'admin' | 'member' | 'viewer';
export type ProviderName = 'demo' | 'openai' | 'gemini' | 'anthropic';
export type ApprovalMode = 'suggest' | 'draft' | 'approval-required';

export interface Organization { id: string; name: string; slug: string; }
export interface Workspace { id: string; organizationId: string; name: string; slug: string; role?: Role; }
export interface Membership { userId: string; workspaceId: string; role: Role; }
export interface UserProfile { id: string; email: string; name: string; }
export interface SessionResponse { user: UserProfile; workspaces: Workspace[]; storageMode: 'postgres' | 'memory'; }
export interface LoginRequest { email: string; password: string; }
export interface RegisterRequest { name: string; email: string; password: string; }

export interface Conversation { id: string; workspaceId: string; userId: string; title: string; createdAt: string; updatedAt: string; }
export interface ChatMessage { id: string; conversationId: string; role: 'user' | 'assistant'; content: string; traceId?: string; createdAt: string; }
export interface ChatRequest { workspaceId: string; message: string; conversationId?: string; agentId?: string; }
export interface ChatCitation { sourceId: string; title: string; excerpt?: string; }
export interface ChatResponse { answer: string; mode: 'demo' | 'provider'; citations: ChatCitation[]; traceId: string; conversationId: string; }

export interface KnowledgeSource { id: string; workspaceId: string; title: string; content: string; sourceType: string; createdBy: string; createdAt: string; }
export interface AgentDefinition { id: string; workspaceId: string; name: string; description: string; enabled: boolean; }
export interface WorkflowDefinition { id: string; workspaceId: string; name: string; trigger: string; action: string; status: 'draft' | 'approval-required' | 'approved'; createdBy: string; createdAt: string; }
export interface AuditEvent { id: string; workspaceId?: string; userId?: string; action: string; targetType?: string; targetId?: string; traceId?: string; createdAt: string; }

export interface PlatformMeta { platform: string; architecture: string; capabilities: string[]; approvalDefault: string; storageMode?: string; authMode?: string; }
