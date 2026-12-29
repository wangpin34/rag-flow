import { ArrowLeftOutlined, BookOutlined, DesktopOutlined, SettingOutlined } from '@ant-design/icons';
import { Button, Segmented, Typography } from 'antd';
import { TRAFFIC_LIGHT_PAD, dragRegion, noDragRegion } from '../titlebar';
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import KnowledgeBaseManager from '../components/KnowledgeBaseManager';
import ProvidersPanel, { ModelsPanel } from './SettingsPanels';

const navItems = [
  { to: '/settings/providers', label: 'Model Providers', icon: <DesktopOutlined /> },
  { to: '/settings/models', label: 'Models', icon: <SettingOutlined /> },
  { to: '/settings/knowledge', label: 'Knowledge Bases', icon: <BookOutlined /> },
];

interface SettingsPageProps {
  colorMode: 'dark' | 'light';
  onColorModeChange: (mode: 'dark' | 'light') => void;
}

export default function SettingsPage({ colorMode, onColorModeChange }: SettingsPageProps) {
  const navigate = useNavigate();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          padding: `12px 20px 12px ${20 + TRAFFIC_LIGHT_PAD}px`,
          borderBottom: '1px solid var(--app-border)',
          ...dragRegion,
        }}
      >
        <Button style={noDragRegion} type="text" icon={<ArrowLeftOutlined />} onClick={() => navigate('/chat')} title="Back to chat" />
        <Typography.Title level={4} style={{ margin: 0, flexShrink: 0 }}>
          Settings
        </Typography.Title>
        <div style={{ ...noDragRegion, marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <Typography.Text>Appearance</Typography.Text>
          <Segmented
            aria-label="Appearance"
            value={colorMode}
            onChange={onColorModeChange}
            options={[{ label: 'Light', value: 'light' }, { label: 'Dark', value: 'dark' }]}
          />
        </div>
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <nav
          style={{
            width: 200,
            flexShrink: 0,
            borderRight: '1px solid var(--app-border)',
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
                background: isActive ? 'rgba(184,115,51,0.16)' : 'transparent',
                color: isActive ? 'var(--app-text)' : 'var(--app-text-secondary)',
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
            <Route index element={<Navigate to="/settings/providers" replace />} />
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
