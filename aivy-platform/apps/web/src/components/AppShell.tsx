import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Bot, BrainCircuit, Boxes, Home, Library, Settings2, Workflow, Sparkles } from 'lucide-react';

const items = [
  { to: '/', label: 'Tổng quan', icon: Home },
  { to: '/chat', label: 'Aivy Chat', icon: Sparkles },
  { to: '/knowledge', label: 'Knowledge', icon: Library },
  { to: '/agents', label: 'Agents', icon: Bot },
  { to: '/workflows', label: 'Workflows', icon: Workflow },
  { to: '/integrations', label: 'Integrations', icon: Boxes },
  { to: '/admin', label: 'Quản trị', icon: Settings2 }
];

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><BrainCircuit size={22}/></div><div><strong>Aivy</strong><span>Platform</span></div></div>
        <div className="workspace-switcher"><span>Workspace</span><strong>IVS Ecosystem</strong><small>Internal · Owner</small></div>
        <nav>{items.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} className={({isActive}) => isActive ? 'nav-item active' : 'nav-item'}><Icon size={18}/><span>{label}</span></NavLink>)}</nav>
        <div className="sidebar-footer"><span className="status-dot"/>AI Gateway: Demo provider</div>
      </aside>
      <main className="main-area">{children}</main>
      <nav className="mobile-nav">{items.slice(0,5).map(({to,label,icon:Icon}) => <NavLink key={to} to={to} end={to === '/'} aria-label={label} className={({isActive}) => isActive ? 'mobile-nav-item active' : 'mobile-nav-item'}><Icon size={20}/></NavLink>)}</nav>
    </div>
  );
}
