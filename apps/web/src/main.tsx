import { FormEvent, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, Bot, BrainCircuit, ChevronDown, CircleCheck, Database, FileText, Gauge, GitBranch, History, LockKeyhole, LogOut, Menu, MessageSquareText, Plug, Search, Send, ShieldCheck, Sparkles, Workflow, X } from 'lucide-react';
import type { AgentDefinition, AuditEvent, ChatMessage, ChatResponse, Conversation, KnowledgeSource, SessionResponse, WorkflowDefinition, Workspace } from '@aivy/contracts';
import './styles.css';

type View = 'Overview' | 'Aivy Chat' | 'Knowledge' | 'Agents' | 'Workflows' | 'Integrations' | 'Governance';
const navigation: Array<[View, any]> = [['Overview', Gauge], ['Aivy Chat', MessageSquareText], ['Knowledge', Database], ['Agents', Bot], ['Workflows', Workflow], ['Integrations', Plug], ['Governance', ShieldCheck]];
const API_BASE = (import.meta.env.VITE_AIVY_API_URL || '').replace(/\/$/, '');

class ApiError extends Error { constructor(message:string, readonly status:number) { super(message); } }
async function api<T>(path:string, init?:RequestInit):Promise<T>{
  let r:Response;
  try { r=await fetch(`${API_BASE}${path}`,{credentials:'include',...init,headers:{...(init?.body?{'content-type':'application/json'}:{}),...(init?.headers||{})}}); }
  catch { throw new ApiError('Không thể kết nối đến máy chủ Aivy. Vui lòng thử lại.', 503); }
  const contentType=r.headers.get('content-type')||'';
  if(!contentType.includes('application/json')) throw new ApiError('Máy chủ Aivy chưa sẵn sàng. Vui lòng thử lại.', 503);
  if(!r.ok){let message=`HTTP ${r.status}`;try{const d=await r.json() as {error?:string};message=d.error||message;}catch{}throw new ApiError(message,r.status);}
  return r.json() as Promise<T>;
}
type RecoveryFragment = {reset?:string;verify?:string;email?:string};
function readAuthFragment():RecoveryFragment{
  const params=new URLSearchParams(location.hash.slice(1));
  const reset=params.get('reset')||undefined,verify=params.get('verify')||undefined,email=params.get('email')||undefined;
  if(reset||verify)history.replaceState(null,'',location.pathname+location.search);
  return {reset,verify,email};
}
function Root(){
  const [session,setSession]=useState<SessionResponse|null|undefined>(undefined);
  const [fragment,setFragment]=useState<RecoveryFragment>(readAuthFragment);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  useEffect(()=>{if(fragment.reset||fragment.verify)return;let active=true;setError('');setSession(undefined);
    api<SessionResponse>('/v1/auth/me').then(value=>{if(active)setSession(value);}).catch(err=>{
      if(!active)return;
      if(err instanceof ApiError&&err.status===401)setSession(null);
      else setError(err instanceof Error?err.message:'Không thể kết nối Aivy');
    });return()=>{active=false;};
  },[retry,fragment]);
  if(fragment.reset||fragment.verify)return <Login key="recovery" fragment={fragment} onLogin={s=>{setSession(s);setFragment({});}} onFinish={()=>{setSession(null);setFragment({});}}/>;
  if(error)return <div className="boot"><Sparkles size={28}/><b>Aivy tạm thời chưa sẵn sàng</b><span role="alert">{error}</span><button className="primary" onClick={()=>setRetry(n=>n+1)}>Thử lại</button></div>;
  if(session===undefined)return <div className="boot"><Sparkles size={28}/><b>Aivy Platform</b><span>Loading secure workspace…</span></div>;
  if(!session)return <Login onLogin={setSession} onFinish={()=>setSession(null)}/>;
  return <App session={session} onLogout={()=>setSession(null)}/>;
}

function Login({onLogin,onFinish,fragment={}}:{onLogin:(s:SessionResponse)=>void;onFinish:()=>void;fragment?:RecoveryFragment}){
  type Mode='login'|'forgot'|'reset'|'register-request'|'register';
  const [mode,setMode]=useState<Mode>(fragment.reset?'reset':fragment.verify?'register':'login');
  const [email,setEmail]=useState(fragment.email||'');const [name,setName]=useState('');
  const [password,setPassword]=useState('');const [confirm,setConfirm]=useState('');const [error,setError]=useState('');const [notice,setNotice]=useState('');const [loading,setLoading]=useState(false);
  const [meta,setMeta]=useState<{registrationEnabled:boolean;passwordRecoveryEmailEnabled:boolean}|null>(null);
  useEffect(()=>{api<typeof meta>('/v1/meta').then(setMeta).catch(()=>setMeta(null));},[]);
  function switchMode(next:Mode){setMode(next);setError('');setNotice('');setPassword('');setConfirm('');}
  const needsPassword=mode==='login'||mode==='reset'||mode==='register';
  const needsConfirmation=mode==='reset'||mode==='register';
  const needsEmail=mode!=='reset';
  async function submit(e:FormEvent){
    e.preventDefault();setError('');setNotice('');
    if(needsConfirmation&&password!==confirm){setError('Mật khẩu xác nhận chưa khớp');return;}
    setLoading(true);
    try{
      if(mode==='forgot'||mode==='register-request'){
        const result=await api<{message:string}>(mode==='forgot'?'/v1/auth/password/request':'/v1/auth/register/request',{method:'POST',body:JSON.stringify({email})});
        setNotice(result.message);return;
      }
      if(mode==='reset'){
        await api('/v1/auth/password/reset',{method:'POST',body:JSON.stringify({token:fragment.reset,password})});
        switchMode('login');setNotice('Đã đặt lại mật khẩu. Các phiên đăng nhập cũ đã hết hiệu lực.');return;
      }
      const path=mode==='register'?'/v1/auth/register':'/v1/auth/login';
      const body=mode==='register'?{name,email,password,verificationToken:fragment.verify}:{email,password};
      onLogin(await api<SessionResponse>(path,{method:'POST',body:JSON.stringify(body)}));
    }catch(err){setError(err instanceof Error?err.message:'Không thể xác thực tài khoản');}
    finally{setLoading(false)}
  }
  const titles:Record<Mode,string>={login:'Đăng nhập Aivy',forgot:'Quên mật khẩu?',reset:'Đặt lại mật khẩu', 'register-request':'Xác minh email',register:'Tạo tài khoản Aivy'};
  const descriptions:Record<Mode,string>={login:'Dùng tài khoản của bạn để vào workspace.',forgot:'Nhập email của tài khoản để nhận liên kết khôi phục.',reset:'Tạo mật khẩu mới. Sau khi hoàn tất, các phiên cũ sẽ hết hiệu lực.', 'register-request':'Xác minh email trước khi tạo tài khoản.',register:'Hoàn tất thông tin tài khoản và Personal Workspace riêng tư.'};
  const unavailable=mode==='forgot'&&meta?.passwordRecoveryEmailEnabled===false;
  const buttonText:Record<Mode,string>={login:'Đăng nhập',forgot:'Gửi liên kết khôi phục',reset:'Đặt lại mật khẩu','register-request':'Gửi liên kết xác minh',register:'Tạo tài khoản'};
  return <div className="login-page"><div className="login-shell">
    <section className="login-brand"><div className="brandmark large"><Sparkles size={25}/></div><span className="eyebrow light">AIVY PLATFORM · IVS ECOSYSTEM</span><h1>AI workspace with<br/><em>control by design.</em></h1><p>Trợ lý AI, không gian tri thức và tự động hóa quy trình nghiệp vụ trong một lớp vận hành có phân quyền, phê duyệt và audit trail.</p></section>
    <form className="login-card" onSubmit={submit}>
      <span className="eyebrow">SECURE ACCESS</span><h2>{titles[mode]}</h2><p>{descriptions[mode]}</p>
      {mode==='register'&&<label>Họ và tên<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name" required/></label>}
      {needsEmail&&<label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@company.com" autoComplete="username" required={true}/></label>}
      {needsPassword&&<label>Mật khẩu<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Ít nhất 10 ký tự, có chữ và số" autoComplete={needsConfirmation?'new-password':'current-password'} required maxLength={256}/></label>}
      {needsConfirmation&&<label>Xác nhận mật khẩu<input type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password" required maxLength={256}/></label>}
      {unavailable&&<p role="status">Gửi email khôi phục chưa hoạt động. Vui lòng liên hệ quản trị viên để nhận liên kết dùng một lần.</p>}
      {notice&&<p role="status" className="auth-notice">{notice}</p>}
      {error&&<div className="form-error" role="alert">{error}</div>}
      <button className="primary login-submit" disabled={loading||unavailable||(needsEmail&&!email)||(needsPassword&&!password)||(needsConfirmation&&!confirm)||(mode==='register'&&!name)}>{loading?'Đang xử lý…':buttonText[mode]}</button>
      {mode==='login'?<><button className="secondary" type="button" onClick={()=>switchMode('forgot')}>Quên mật khẩu?</button>{meta?.registrationEnabled&&<button className="secondary" type="button" onClick={()=>switchMode('register-request')}>Chưa có tài khoản? Đăng ký</button>}</>:<button className="secondary" type="button" onClick={()=>{if(fragment.reset||fragment.verify)onFinish();else switchMode('login')}}>Quay lại đăng nhập</button>}
      <small>Liên kết xác minh và khôi phục chỉ sử dụng một lần, hết hạn sau 20 phút. Tài khoản mới không được tự động cấp quyền IVS.</small>
    </form></div></div>;
}

function App({session,onLogout}:{session:SessionResponse;onLogout:()=>void}) {
  const [view,setView]=useState<View>('Overview'); const[mobile,setMobile]=useState(false);
  const [workspaceId,setWorkspaceId]=useState(session.workspaces[0]?.id||'');
  const workspace=useMemo(()=>session.workspaces.find(w=>w.id===workspaceId)||session.workspaces[0],[session.workspaces,workspaceId]);
  async function logout(){try{await api('/v1/auth/logout',{method:'POST'});}finally{onLogout();}}
  if(!workspace)return <div className="boot"><LockKeyhole/><b>No workspace access</b><span>Contact an organization owner.</span><button onClick={logout}>Sign out</button></div>;
  return <div className="app"><aside className={mobile?'sidebar open':'sidebar'}><div className="brand"><div className="brandmark"><Sparkles size={19}/></div><div><b>Aivy</b><span>Platform</span></div><button className="mobile-close" onClick={()=>setMobile(false)}><X size={18}/></button></div><label className="workspace-select"><span>Workspace</span><div><div className="ws-icon">{workspace.name.slice(0,2).toUpperCase()}</div><select value={workspace.id} onChange={e=>setWorkspaceId(e.target.value)}>{session.workspaces.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select><ChevronDown size={16}/></div><small>{workspace.role||'member'} · {session.storageMode}</small></label><nav>{navigation.map(([name,Icon])=><button key={name} className={view===name?'nav active':'nav'} onClick={()=>{setView(name);setMobile(false)}}><Icon size={18}/><span>{name}</span>{name==='Aivy Chat'&&<i>AI</i>}</button>)}</nav><div className="sidebar-foot"><div className="secure"><LockKeyhole size={16}/><div><b>Approval mode</b><span>External actions require review</span></div></div><div className="user"><span>{initials(session.user.name)}</span><div><b>{session.user.name}</b><small>{workspace.role||'member'}</small></div><button title="Sign out" onClick={logout}><LogOut size={16}/></button></div></div></aside>{mobile&&<div className="scrim" onClick={()=>setMobile(false)}/>}<main><header><button className="mobile-menu" onClick={()=>setMobile(true)}><Menu size={20}/></button><div className="search"><Search size={17}/><input placeholder="Search workspace…"/><kbd>⌘ K</kbd></div><div className="top-status"><span className="dot"/>Production workspace</div></header><div className="content" key={workspace.id}>{view==='Overview'?<Overview workspace={workspace} onOpen={setView}/>:view==='Aivy Chat'?<Chat workspace={workspace}/>:view==='Knowledge'?<Knowledge workspace={workspace}/>:view==='Agents'?<Agents workspace={workspace}/>:view==='Workflows'?<Workflows workspace={workspace}/>:view==='Governance'?<Governance workspace={workspace}/>:<Integrations/>}</div></main></div>;
}

function Overview({workspace,onOpen}:{workspace:Workspace;onOpen:(v:View)=>void}){
  return <><section className="hero"><div><span className="eyebrow">{workspace.name.toUpperCase()}</span><h1>Work with knowledge.<br/><em>Automate with control.</em></h1><p>Aivy combines workspace-aware AI assistance, trusted knowledge, role-scoped agents and governed automation.</p><div className="hero-actions"><button className="primary" onClick={()=>onOpen('Aivy Chat')}><Sparkles size={17}/>Ask Aivy</button><button className="secondary" onClick={()=>onOpen('Knowledge')}><FileText size={17}/>Add knowledge</button></div></div><div className="hero-orbit"><div className="core"><BrainCircuit size={31}/><b>Aivy Core</b><span>AI Gateway</span></div><span className="orbit o1"><Database size={17}/></span><span className="orbit o2"><GitBranch size={17}/></span><span className="orbit o3"><ShieldCheck size={17}/></span></div></section><div className="stat-grid">{[[Database,'Knowledge','Workspace-scoped'],[Bot,'Agents','Role-based'],[Workflow,'Workflows','Approval-first'],[ShieldCheck,'Governance','RBAC + audit']].map(([Icon,label,note]:any)=><article className="stat" key={label}><div className="stat-icon"><Icon size={19}/></div><span>{label}</span><strong>Ready</strong><small>{note}</small></article>)}</div><div className="grid2"><section className="panel"><div className="panel-head"><div><span className="eyebrow">FOUNDATION</span><h2>Platform readiness</h2></div><Activity size={20}/></div><div className="readiness">{['Workspace shell','Authentication','Workspace RBAC','Conversation persistence','Knowledge retrieval','Agent registry','Approval workflow','Audit trail'].map(a=><div key={a}><span>{a}</span><b className="ready">Ready</b></div>)}</div></section><section className="panel"><div className="panel-head"><div><span className="eyebrow">GOVERNANCE</span><h2>Execution policy</h2></div><ShieldCheck size={20}/></div><div className="policy"><CircleCheck/><div><b>Read & analyze</b><span>Allowed only inside an authorized workspace.</span></div></div><div className="policy"><FileText/><div><b>Create drafts</b><span>Member+ roles may create knowledge and workflows.</span></div></div><div className="policy"><LockKeyhole/><div><b>External actions</b><span>Admin approval required before execution connectors are enabled.</span></div></div></section></div></>;
}

function Chat({workspace}:{workspace:Workspace}){
  const [conversations,setConversations]=useState<Conversation[]>([]);const[conversationId,setConversationId]=useState<string>();const[messages,setMessages]=useState<ChatMessage[]>([]);const[value,setValue]=useState('');const[loading,setLoading]=useState(false);const[agents,setAgents]=useState<AgentDefinition[]>([]);const[agentId,setAgentId]=useState('');const[error,setError]=useState('');
  useEffect(()=>{setConversationId(undefined);setMessages([]);Promise.all([api<{items:Conversation[]}>(`/v1/conversations?workspaceId=${encodeURIComponent(workspace.id)}`),api<{items:AgentDefinition[]}>(`/v1/agents?workspaceId=${encodeURIComponent(workspace.id)}`)]).then(([c,a])=>{setConversations(c.items);setAgents(a.items);}).catch(e=>setError(e.message));},[workspace.id]);
  async function openConversation(id:string){setConversationId(id);try{const d=await api<{items:ChatMessage[]}>(`/v1/conversations/${id}/messages?workspaceId=${encodeURIComponent(workspace.id)}`);setMessages(d.items);}catch(e){setError(e instanceof Error?e.message:'Unable to load conversation');}}
  async function submit(e:FormEvent){e.preventDefault();const text=value.trim();if(!text||loading)return;setValue('');setLoading(true);setError('');const optimistic:ChatMessage={id:`tmp-${Date.now()}`,conversationId:conversationId||'',role:'user',content:text,createdAt:new Date().toISOString()};setMessages(m=>[...m,optimistic]);try{const d=await api<ChatResponse>('/v1/chat',{method:'POST',body:JSON.stringify({workspaceId:workspace.id,message:text,conversationId,agentId:agentId||undefined})});setConversationId(d.conversationId);setMessages(m=>[...m,{id:d.traceId,conversationId:d.conversationId,role:'assistant',content:d.answer,traceId:d.traceId,createdAt:new Date().toISOString()}]);const c=await api<{items:Conversation[]}>(`/v1/conversations?workspaceId=${encodeURIComponent(workspace.id)}`);setConversations(c.items);}catch(err){setError(err instanceof Error?err.message:'Chat failed');}finally{setLoading(false)}}
  return <div className="chat-workspace"><aside className="history-panel"><div className="panel-title"><History size={16}/><b>Conversations</b><button onClick={()=>{setConversationId(undefined);setMessages([])}}>New</button></div>{conversations.length===0?<p className="empty">No conversations yet.</p>:conversations.map(c=><button key={c.id} className={conversationId===c.id?'history-item active':'history-item'} onClick={()=>openConversation(c.id)}><span>{c.title}</span><small>{new Date(c.updatedAt).toLocaleString()}</small></button>)}</aside><section className="chat-layout"><div className="chat-head"><div><span className="eyebrow">{workspace.name.toUpperCase()}</span><h1>Aivy Chat</h1><p>Persistent conversation · workspace RBAC · knowledge citations.</p></div><select className="agent-select" value={agentId} onChange={e=>setAgentId(e.target.value)}><option value="">Aivy Core</option>{agents.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></div><div className="messages">{messages.length===0&&<div className="message aivy"><div className="avatar"><Sparkles size={17}/></div><div><b>Aivy</b><p>Tôi đã sẵn sàng trong {workspace.name}. Chọn agent nếu cần vai trò chuyên biệt hoặc gửi yêu cầu trực tiếp.</p></div></div>}{messages.map(m=><div key={m.id} className={`message ${m.role==='assistant'?'aivy':'user'}`}><div className="avatar">{m.role==='assistant'?<Sparkles size={17}/>:initials('You')}</div><div><b>{m.role==='assistant'?'Aivy':'You'}</b><p>{m.content}</p>{m.traceId&&<small>Trace: {m.traceId}</small>}</div></div>)}{loading&&<div className="message aivy"><div className="avatar"><Sparkles size={17}/></div><div><b>Aivy</b><p className="typing">Processing workspace context…</p></div></div>}</div>{error&&<div className="inline-error">{error}</div>}<form className="composer" onSubmit={submit}><textarea value={value} onChange={e=>setValue(e.target.value)} placeholder="Ask Aivy to analyze, draft or structure work…" rows={2}/><div><span>Workspace context + audit enabled</span><button disabled={loading||!value.trim()}><Send size={17}/></button></div></form></section></div>;
}

function Knowledge({workspace}:{workspace:Workspace}){
  const[items,setItems]=useState<KnowledgeSource[]>([]);const[title,setTitle]=useState('');const[content,setContent]=useState('');const[error,setError]=useState('');
  const load=()=>api<{items:KnowledgeSource[]}>(`/v1/knowledge?workspaceId=${encodeURIComponent(workspace.id)}`).then(d=>setItems(d.items)).catch(e=>setError(e.message));useEffect(()=>{void load();},[workspace.id]);
  async function submit(e:FormEvent){e.preventDefault();setError('');try{await api('/v1/knowledge',{method:'POST',body:JSON.stringify({workspaceId:workspace.id,title,content,sourceType:'note'})});setTitle('');setContent('');await load();}catch(err){setError(err instanceof Error?err.message:'Unable to add knowledge');}}
  return <section><ModuleHeader icon={Database} title="Knowledge Workspace" desc="Trusted workspace sources used by Aivy retrieval and citations."/><div className="split-grid"><form className="panel form-panel" onSubmit={submit}><h3>Add knowledge note</h3><label>Title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="SOP / policy / product note"/></label><label>Content<textarea rows={10} value={content} onChange={e=>setContent(e.target.value)} placeholder="Paste trusted content…"/></label>{error&&<div className="form-error">{error}</div>}<button className="primary" disabled={!title.trim()||!content.trim()}>Add to workspace</button></form><div className="panel list-panel"><h3>Sources <span>{items.length}</span></h3>{items.length===0?<p className="empty">No knowledge sources yet.</p>:items.map(x=><article className="source" key={x.id}><div><b>{x.title}</b><small>{x.sourceType} · {new Date(x.createdAt).toLocaleString()}</small></div><p>{x.content}</p></article>)}</div></div></section>;
}

function Agents({workspace}:{workspace:Workspace}){const[items,setItems]=useState<AgentDefinition[]>([]);useEffect(()=>{api<{items:AgentDefinition[]}>(`/v1/agents?workspaceId=${encodeURIComponent(workspace.id)}`).then(d=>setItems(d.items));},[workspace.id]);return <section><ModuleHeader icon={Bot} title="Aivy Agents" desc="Role-specific assistants with workspace-scoped knowledge and policy boundaries."/><div className="module-grid">{items.map((a,i)=><article key={a.id}><span>0{i+1}</span><h3>{a.name}</h3><p>{a.description}</p><b>{a.enabled?'Enabled':'Disabled'}</b></article>)}</div></section>}

function Workflows({workspace}:{workspace:Workspace}){const[items,setItems]=useState<WorkflowDefinition[]>([]);const[name,setName]=useState('');const[trigger,setTrigger]=useState('');const[action,setAction]=useState('');const[error,setError]=useState('');const load=()=>api<{items:WorkflowDefinition[]}>(`/v1/workflows?workspaceId=${encodeURIComponent(workspace.id)}`).then(d=>setItems(d.items)).catch(e=>setError(e.message));useEffect(()=>{void load();},[workspace.id]);async function submit(e:FormEvent){e.preventDefault();try{await api('/v1/workflows',{method:'POST',body:JSON.stringify({workspaceId:workspace.id,name,trigger,action})});setName('');setTrigger('');setAction('');await load();}catch(err){setError(err instanceof Error?err.message:'Workflow create failed');}}async function approve(id:string){try{await api(`/v1/workflows/${id}/approve`,{method:'POST',body:JSON.stringify({workspaceId:workspace.id})});await load();}catch(err){setError(err instanceof Error?err.message:'Approval failed');}}return <section><ModuleHeader icon={Workflow} title="Workflow Automation" desc="Trigger → AI / condition → approval → action → audit."/><div className="split-grid"><form className="panel form-panel" onSubmit={submit}><h3>Create governed workflow</h3><label>Name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Weekly operations brief"/></label><label>Trigger<input value={trigger} onChange={e=>setTrigger(e.target.value)} placeholder="Every Monday 08:00"/></label><label>Action<textarea rows={5} value={action} onChange={e=>setAction(e.target.value)} placeholder="Summarize workspace updates and create a draft report."/></label>{error&&<div className="form-error">{error}</div>}<button className="primary" disabled={!name||!trigger||!action}>Create for approval</button></form><div className="panel list-panel"><h3>Workflow registry <span>{items.length}</span></h3>{items.length===0?<p className="empty">No workflows yet.</p>:items.map(x=><article className="workflow-row" key={x.id}><div><b>{x.name}</b><small>{x.trigger}</small><p>{x.action}</p></div><div><span className={`status ${x.status}`}>{x.status}</span>{x.status==='approval-required'&&workspace.role&&['owner','admin'].includes(workspace.role)&&<button onClick={()=>approve(x.id)}>Approve</button>}</div></article>)}</div></div></section>}

function Governance({workspace}:{workspace:Workspace}){const[items,setItems]=useState<AuditEvent[]>([]);const[error,setError]=useState('');useEffect(()=>{api<{items:AuditEvent[]}>(`/v1/audit?workspaceId=${encodeURIComponent(workspace.id)}`).then(d=>setItems(d.items)).catch(e=>setError(e.message));},[workspace.id]);return <section><ModuleHeader icon={ShieldCheck} title="Governance & Audit" desc="Workspace role enforcement and traceable platform events."/><div className="panel list-panel"><h3>Audit trail <span>{items.length}</span></h3>{error&&<div className="form-error">{error}</div>}{items.map(x=><article className="audit-row" key={x.id}><div><b>{x.action}</b><small>{x.targetType||'platform'} {x.targetId?`· ${x.targetId}`:''}</small></div><div><span>{new Date(x.createdAt).toLocaleString()}</span>{x.traceId&&<small>{x.traceId}</small>}</div></article>)}</div></section>}

function Integrations(){return <section><ModuleHeader icon={Plug} title="Integrations" desc="Connect Aivy to business systems without exposing provider credentials to the browser."/><div className="module-grid">{[['Google Drive / Docs','Knowledge source connector'],['Gmail / Calendar','Approval-controlled communication and scheduling'],['GitHub','Repository and delivery context'],['REST API / Webhook','Business system tool execution']].map(([a,b],i)=><article key={a}><span>0{i+1}</span><h3>{a}</h3><p>{b}</p><b>Connector boundary ready</b></article>)}</div></section>}

function ModuleHeader({icon:Icon,title,desc}:{icon:any;title:string;desc:string}){return <div className="module-hero"><div className="module-icon"><Icon size={25}/></div><div><span className="eyebrow">AIVY PLATFORM MODULE</span><h1>{title}</h1><p>{desc}</p></div><span className="phase">Phase 1</span></div>}
function initials(name:string){return name.trim().split(/\s+/).slice(-2).map(x=>x[0]).join('').toUpperCase()||'AI';}

createRoot(document.getElementById('root')!).render(<Root/>);
