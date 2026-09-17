import { useState } from 'react';
import { Send, Sparkles, Paperclip, BookOpenCheck } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { sendChat } from '../lib/api';

type Message = { role: 'user' | 'assistant'; text: string; meta?: string };

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([{ role: 'assistant', text: 'Tôi là Aivy. Tôi có thể hỗ trợ phân tích nghiệp vụ, làm việc với knowledge của workspace và chuẩn bị workflow có kiểm soát.', meta: 'Aivy Core · Workspace context enabled' }]);
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
    const text = value.trim(); if (!text || loading) return;
    setMessages(m => [...m, {role:'user', text}]); setValue(''); setLoading(true);
    try {
      const result = await sendChat({ workspaceId: 'ivs-ecosystem', message: text });
      setMessages(m => [...m, {role:'assistant', text: result.answer, meta: `${result.mode.toUpperCase()} · trace ${result.traceId.slice(0,8)}`}]);
    } catch {
      setMessages(m => [...m, {role:'assistant', text: 'API chưa chạy. Khởi động `npm run dev:api` để kết nối AI Gateway local.', meta: 'Connection fallback' }]);
    } finally { setLoading(false); }
  }

  return <div className="page chat-page"><PageHeader eyebrow="AI ASSISTANT" title="Aivy Chat" description="Hội thoại có workspace context, knowledge retrieval và trace." action={<button className="ghost-btn"><BookOpenCheck size={16}/> Sources</button>}/>
    <div className="chat-layout"><section className="chat-panel"><div className="messages">{messages.map((m,i)=><div key={i} className={`message ${m.role}`}><div className="message-avatar">{m.role==='assistant'?<Sparkles size={17}/>: 'MT'}</div><div className="message-body"><div className="message-label">{m.role==='assistant'?'Aivy':'Bạn'}</div><p>{m.text}</p>{m.meta && <small>{m.meta}</small>}</div></div>)}{loading && <div className="typing">Aivy đang xử lý…</div>}</div>
      <div className="composer"><button aria-label="Attach"><Paperclip size={18}/></button><textarea value={value} onChange={e=>setValue(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();submit();}}} placeholder="Yêu cầu Aivy phân tích, tìm trong knowledge hoặc chuẩn bị workflow…"/><button className="send-btn" onClick={submit} aria-label="Send"><Send size={18}/></button></div></section>
      <aside className="context-panel"><span className="eyebrow">ACTIVE CONTEXT</span><h3>IVS Ecosystem</h3><div className="context-chip">12 Knowledge sources</div><div className="context-chip">Agent: Aivy Core</div><div className="context-chip">Mode: Suggest / Draft</div><hr/><strong>Execution policy</strong><p>External actions are disabled in Phase 0. Approval-required mode will be the default for production tools.</p></aside></div>
  </div>;
}
