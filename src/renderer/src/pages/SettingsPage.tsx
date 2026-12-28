import { ArrowLeftOutlined, BookOutlined, DesktopOutlined, SettingOutlined } from '@ant-design/icons';
import { Button, Typography } from 'antd';
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import KnowledgeBaseManager from '../components/KnowledgeBaseManager';
import ProvidersPanel, { ModelsPanel } from './SettingsPanels';

const navItems = [
  { to: 'providers', label: 'Model Providers', icon: <DesktopOutlined /> },
  { to: 'models', label: 'Models', icon: <SettingOutlined /> },
  { to: 'knowledge', label: 'Knowledge Bases', icon: <BookOutlined /> },
];

export default function SettingsPage() {
  const navigate = useNavigate();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '12px 20px',
          borderBottom: '1px solid rgba(255,255,255,0.09)',
        }}
      >
        <Button type="text" icon={<ArrowLeftOutlined />} onClick={() => navigate('/chat')} title="Back to chat" />
        <Typography.Title level={4} style={{ margin: 0 }}>
          Settings
        </Typography.Title>
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <nav
          style={{
            width: 200,
            flexShrink: 0,
            borderRight: '1px solid rgba(255,255,255,0.09)',
            padding: '12px 0',
            overflowY: 'auto',
          }}
        >
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '9px 20px',
                margin: '1px 8px',
                borderRadius: 6,
                fontSize: 14,
                textDecoration: 'none',
                background: isActive ? 'rgba(255,255,255,0.1)' : 'transparent',
                color: isActive ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.55)',
                fontWeight: isActive ? 500 : 400,
              })}
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <Routes>
            <Route index element={<Navigate to="providers" replace />} />
            <Route
              path="providers"
              element={
                <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px' }}>
                  <ProvidersPanel />
                </div>
              }
            />
            <Route
              path="models"
              element={
                <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px' }}>
                  <ModelsPanel />
                </div>
              }
            />
            <Route path="knowledge" element={<KnowledgeBaseManager />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}
