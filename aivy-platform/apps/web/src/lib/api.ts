import type { ChatRequest, ChatResponse } from '@aivy/contracts';

const explicitApi = import.meta.env.VITE_AIVY_API_URL?.replace(/\/$/, '');
const baseUrl = explicitApi ? explicitApi : '/api';

export async function sendChat(payload: ChatRequest): Promise<ChatResponse> {
  const response = await fetch(`${baseUrl}/v1/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error(`Aivy API returned ${response.status}`);
  return response.json();
}
