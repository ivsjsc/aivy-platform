import { FormEvent, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, Bot, BrainCircuit, ChevronDown, CircleCheck, Database, FileText, Gauge, GitBranch, LockKeyhole, Menu, MessageSquareText, Plug, Search, Send, Settings, ShieldCheck, Sparkles, Workflow, X } from 'lucide-react';
import type { ChatResponse } from '@aivy/contracts';
import './styles.css';

type View = 'Overview' | 'Aivy Chat' | 'Knowledge' | 'Agents' | 'Workflows' | 'Integrations' | 'Governance';
const navigation: Array<[View, any]> = [['Overview', Gauge], ['Aivy Chat', MessageSquareText], ['Knowledge', Database], ['Agents', Bot], ['Workflows', Workflow], ['Integrations', Plug], ['Governance', ShieldCheck]];
const cards = [
  { label: 'Knowledge sources', value: '0', note: 'Ready for ingestion', icon: Database },
  { label: 'AI agents', value: '4', note: 'Draft registry', icon: Bot },
  { label: 'Active workflows', value: '0', note: 'Approval-first', icon: Workflow },
  { label: 'Audit coverage', value: 'Trace ID', note: 'Every AI request', icon: ShieldCheck }
];

function App() {
  const [view, setView] = useState<View>('Overview');
  const [mobile, setMobile] = useState(false);
  const [workspace] = useState('IVS Core Workspace');
  return <div className="app">
    <aside className={mobile ? 'sidebar open' : 'sidebar'}>
      <div className="brand"><div className="brandmark"><Sparkles size={19}/></div><div><b>Aivy</b><span>Platform</span></div><button className="mobile-close" onClick={()=>setMobile(false)}><X size={18}/></button></div>
      <button className="workspace"><div className="ws-icon">IV</div><div><span>Workspace</span><b>{workspace}</b></div><ChevronDown size={16}/></button>
      <nav>{navigation.map(([name, Icon]) => <button key={name} className={view===name?'nav active':'nav'} onClick={()=>{setView(name);setMobile(false)}}><Icon size={18}/><span>{name}</span>{name==='Aivy Chat'&&<i>AI</i>}</button>)}</nav>
      <div className="sidebar-foot"><div className="secure"><LockKeyhole size={16}/><div><b>Approval mode</b><span>External actions require review</span></div></div><button className="user"><span>MT</span><div><b>Minh Triết</b><small>Owner</small></div><Settings size={16}/></button></div>
    </aside>
    {mobile && <div className="scrim" onClick={()=>setMobile(false)}/>}
    <main>
      <header><button className="mobile-menu" onClick={()=>setMobile(true)}><Menu size={20}/></button><div className="search"><Search size={17}/><input placeholder="Search workspace…"/><kbd>⌘ K</kbd></div><div className="top-status"><span className="dot"/>API foundation</div></header>
      <div className="content">{view==='Overview'?<Overview onOpen={setView}/>:view==='Aivy Chat'?<Chat workspace={workspace}/>:<ModulePage view={view}/>}</div>
    </main>
  </div>
}

function Overview({onOpen}:{onOpen:(v:View)=>void}) {
  return <><section className="hero"><div><span className="eyebrow">AI WORKSPACE · IVS ECOSYSTEM</span><h1>Work with knowledge.<br/><em>Automate with control.</em></h1><p>Aivy brings AI assistance, trusted workspace knowledge and governed automation into one operating layer.</p><div className="hero-actions"><button className="primary" onClick={()=>onOpen('Aivy Chat')}><Sparkles size={17}/>Ask Aivy</button><button className="secondary" onClick={()=>onOpen('Knowledge')}><FileText size={17}/>Add knowledge</button></div></div><div className="hero-orbit"><div className="core"><BrainCircuit size={31}/><b>Aivy Core</b><span>AI Gateway</span></div><span className="orbit o1"><Database size={17}/></span><span className="orbit o2"><GitBranch size={17}/></span><span className="orbit o3"><ShieldCheck size={17}/></span></div></section>
  <div className="stat-grid">{cards.map(({label,value,note,icon:Icon})=><article className="stat" key={label}><div className="stat-icon"><Icon size={19}/></div><span>{label}</span><strong>{value}</strong><small>{note}</small></article>)}</div>
  <div className="grid2"><section className="panel"><div className="panel-head"><div><span className="eyebrow">FOUNDATION</span><h2>Platform readiness</h2></div><Activity size={20}/></div><div className="readiness">{[['Workspace shell','Ready'],['AI Gateway','Ready'],['Provider abstraction','Ready'],['Identity + RBAC','Next'],['Knowledge RAG','Next'],['Workflow runtime','Next']].map(([a,b])=><div key={a}><span>{a}</span><b className={b==='Ready'?'ready':'next'}>{b}</b></div>)}</div></section>
  <section className="panel"><div className="panel-head"><div><span className="eyebrow">GOVERNANCE</span><h2>Execution policy</h2></div><ShieldCheck size={20}/></div><div className="policy"><CircleCheck/><div><b>Read & analyze</b><span>Execute when authorized by workspace membership.</span></div></div><div className="policy"><FileText/><div><b>Create drafts</b><span>AI-generated changes remain reviewable by default.</span></div></div><div className="policy"><LockKeyhole/><div><b>External actions</b><span>Approval required until policy explicitly permits autonomy.</span></div></div></section></div></>
}

function Chat({workspace}:{workspace:string}) {
  const [messages,setMessages]=useState<Array<{role:'user'|'aivy';text:string;trace?:string}>>([{role:'aivy',text:'Tôi là Aivy. Hãy giao một nhiệm vụ liên quan đến phân tích, tài liệu, dữ liệu hoặc quy trình trong workspace này.'}]);
  const [value,setValue]=useState(''); const [loading,setLoading]=useState(false);
  const apiBase=useMemo(()=>import.meta.env.VITE_AIVY_API_URL?.replace(/\/$/,'')||'/api',[]);
  async function submit(e:FormEvent){e.preventDefault(); const text=value.trim(); if(!text||loading)return; setValue(''); setMessages(m=>[...m,{role:'user',text}]); setLoading(true); try{const r=await fetch(`${apiBase}/v1/chat`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({workspaceId:'ivs-core',message:text})}); if(!r.ok) throw new Error(await r.text()); const d=await r.json() as ChatResponse; setMessages(m=>[...m,{role:'aivy',text:d.answer,trace:d.traceId}]);}catch{setMessages(m=>[...m,{role:'aivy',text:'Không thể kết nối Aivy API. Kiểm tra VITE_AIVY_API_URL hoặc trạng thái Railway API.'}]);}finally{setLoading(false)}}
  return <section className="chat-layout"><div className="chat-head"><div><span className="eyebrow">{workspace.toUpperCase()}</span><h1>Aivy Chat</h1><p>Workspace-aware AI gateway · actions remain approval controlled.</p></div><span className="mode"><span className="dot"/>Gateway</span></div><div className="messages">{messages.map((m,i)=><div key={i} className={`message ${m.role}`}><div className="avatar">{m.role==='aivy'?<Sparkles size={17}/>: 'MT'}</div><div><b>{m.role==='aivy'?'Aivy':'You'}</b><p>{m.text}</p>{m.trace&&<small>Trace: {m.trace}</small>}</div></div>)}{loading&&<div className="message aivy"><div className="avatar"><Sparkles size={17}/></div><div><b>Aivy</b><p className="typing">Processing workspace context…</p></div></div>}</div><form className="composer" onSubmit={submit}><textarea value={value} onChange={e=>setValue(e.target.value)} placeholder="Ask Aivy to analyze, draft or structure work…" rows={2}/><div><span>Workspace context enabled</span><button disabled={loading||!value.trim()}><Send size={17}/></button></div></form></section>
}

function ModulePage({view}:{view:View}) {
  const data:Record<string,{icon:any,title:string,desc:string,items:string[]}>= {
    Knowledge:{icon:Database,title:'Knowledge Workspace',desc:'Connect documents and trusted sources, then retrieve evidence with citations.',items:['File / PDF / DOCX ingestion','Google Drive connector','Chunking + embeddings','Semantic retrieval + citations']},
    Agents:{icon:Bot,title:'Aivy Agents',desc:'Role-specific assistants with scoped knowledge, tools and approval policies.',items:['Business Analyst Agent','Education Operations Agent','Product Agent','Operations Assistant']},
    Workflows:{icon:Workflow,title:'Workflow Automation',desc:'Trigger → AI → condition → approval → action → audit.',items:['Workflow builder','Approval inbox','Tool execution policy','Run history + audit trail']},
    Integrations:{icon:Plug,title:'Integrations',desc:'Connect Aivy to the systems already used by IVS and partner workspaces.',items:['Google Drive / Docs','Gmail / Calendar','GitHub','REST API / Webhook']},
    Governance:{icon:ShieldCheck,title:'Governance & Admin',desc:'Control tenants, users, roles, AI budgets, policies and auditability.',items:['Organization + Workspace','RBAC / membership','AI usage & budgets','Audit events']}
  }; const d=data[view]||data.Knowledge; const Icon=d.icon;
  return <section><div className="module-hero"><div className="module-icon"><Icon size={25}/></div><div><span className="eyebrow">AIVY PLATFORM MODULE</span><h1>{d.title}</h1><p>{d.desc}</p></div><span className="phase">Phase 1</span></div><div className="module-grid">{d.items.map((x,i)=><article key={x}><span>0{i+1}</span><h3>{x}</h3><p>{i<2?'Foundation specification ready for implementation.':'Scheduled after identity and persistence boundaries.'}</p><b>{i<2?'Foundation':'Queued'}</b></article>)}</div></section>
}

createRoot(document.getElementById('root')!).render(<App/>);
