import { Routes, Route, Navigate } from 'react-router-dom';
import AppShell from './components/AppShell';
import Dashboard from './pages/Dashboard';
import Chat from './pages/Chat';
import Knowledge from './pages/Knowledge';
import Agents from './pages/Agents';
import Workflows from './pages/Workflows';
import Integrations from './pages/Integrations';
import Admin from './pages/Admin';

export default function App(){return <AppShell><Routes><Route path="/" element={<Dashboard/>}/><Route path="/chat" element={<Chat/>}/><Route path="/knowledge" element={<Knowledge/>}/><Route path="/agents" element={<Agents/>}/><Route path="/workflows" element={<Workflows/>}/><Route path="/integrations" element={<Integrations/>}/><Route path="/admin" element={<Admin/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></AppShell>}
