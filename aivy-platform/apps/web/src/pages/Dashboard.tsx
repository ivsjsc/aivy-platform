import { ArrowUpRight, Bot, FileText, MessageSquareText, ShieldCheck, Workflow } from 'lucide-react';
import PageHeader from '../components/PageHeader';

const metrics = [
  { label: 'Knowledge sources', value: '12', detail: '10 ready · 2 indexing', icon: FileText },
  { label: 'Agents', value: '4', detail: '3 ready · 1 draft', icon: Bot },
  { label: 'Active workflows', value: '6', detail: '98.4% successful runs', icon: Workflow },
  { label: 'Conversations', value: '28', detail: 'Last 30 days', icon: MessageSquareText }
];

export default function Dashboard() {
  return <div className="page"><PageHeader eyebrow="AIVY WORKSPACE" title="Trung tâm AI cho hệ sinh thái IVS" description="Chat, tri thức, agent và workflow được quản trị trong cùng một workspace có kiểm soát." action={<button className="primary-btn">+ Tạo workspace</button>}/>
    <section className="hero-grid"><div className="hero-card"><span className="pill">Phase 0 · Foundation</span><h2>Business context → Knowledge → AI → Action</h2><p>Aivy không chỉ trả lời câu hỏi. Nền tảng được chuẩn bị để truy xuất tri thức theo workspace, gọi công cụ, yêu cầu phê duyệt và lưu audit trail.</p><div className="hero-actions"><a href="/chat" className="primary-btn">Mở Aivy Chat <ArrowUpRight size={16}/></a><a href="/knowledge" className="ghost-btn">Quản lý Knowledge</a></div></div>
    <div className="governance-card"><ShieldCheck size={28}/><h3>Governance mặc định</h3><p>Workspace isolation, RBAC, server-side AI gateway, approval mode và audit trace được đặt làm nền tảng kiến trúc.</p><ul><li>Không đưa API key AI ra frontend</li><li>Action quan trọng cần approval</li><li>Source citation sẵn trong contract</li></ul></div></section>
    <section className="metrics-grid">{metrics.map(({label,value,detail,icon:Icon}) => <article className="metric-card" key={label}><div className="metric-icon"><Icon size={18}/></div><div className="metric-value">{value}</div><strong>{label}</strong><span>{detail}</span></article>)}</section>
    <section className="section-block"><div className="section-title"><div><span className="eyebrow">CORE LAYERS</span><h2>Kiến trúc sản phẩm</h2></div></div><div className="layer-grid"><div><span>01</span><h3>Aivy AI</h3><p>Chat, ask, analyze, generate, agent runtime.</p></div><div><span>02</span><h3>Knowledge Workspace</h3><p>Sources, indexing, retrieval, citations.</p></div><div><span>03</span><h3>Automation</h3><p>Trigger → condition → AI → approval → action.</p></div><div><span>04</span><h3>Governance</h3><p>Organization, workspace, RBAC, audit, usage.</p></div></div></section>
  </div>;
}
