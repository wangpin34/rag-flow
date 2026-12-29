import {
  EditOutlined,
  EllipsisOutlined,
  InboxOutlined,
  MenuFoldOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { App as AntdApp, Button, ConfigProvider, Dropdown, theme } from 'antd';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import ChatList from './components/ChatList';
import ThemeToggle from './components/ThemeToggle';
import { TITLEBAR_HEIGHT, TRAFFIC_LIGHT_PAD, dragRegion, noDragRegion } from './titlebar';
import type { LayoutContext } from './layout-context';
import ArchivedChats from './pages/ArchivedChats';
import ChatView from './pages/ChatView';
import SettingsPage from './pages/SettingsPage';

const BORDER = '1px solid var(--app-border)';

interface ThemeProps {
  colorMode: 'dark' | 'light';
  onColorModeChange: (mode: 'dark' | 'light') => void;
}

function MainLayout({ colorMode, onColorModeChange }: ThemeProps) {
  const navigate = useNavigate();
  const [chatListKey, setChatListKey] = useState(0);
  const [siderVisible, setSiderVisible] = useState(true);
  const [siderWidth, setSiderWidth] = useState(280);
  const drag = useRef({ startX: 0, startWidth: 280 });

  const refreshChatList = useCallback(() => setChatListKey((k) => k + 1), []);

  const onResizeStart = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { startX: e.clientX, startWidth: siderWidth };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onResizeMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    setSiderWidth(
      Math.max(180, Math.min(600, drag.current.startWidth + e.clientX - drag.current.startX)),
    );
  };
  const onResizeEnd = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <div
        style={{
          ...dragRegion,
          height: TITLEBAR_HEIGHT,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: `0 16px 0 ${TRAFFIC_LIGHT_PAD + 16}px`,
          borderBottom: BORDER,
        }}
      >
        <Button
          style={noDragRegion}
          shape="circle"
          size="small"
          type="text"
          icon={<MenuFoldOutlined rotate={siderVisible ? 0 : 180} />}
          title={siderVisible ? 'Hide sidebar' : 'Show sidebar'}
          onClick={() => setSiderVisible((v) => !v)}
        />
        <Button
          style={noDragRegion}
          shape="circle"
          size="small"
          type="text"
          icon={<EditOutlined />}
          title="New Chat"
          onClick={() => navigate('/chat')}
        />
        <div style={{ marginLeft: 'auto' }}>
          <ThemeToggle colorMode={colorMode} onChange={onColorModeChange} />
        </div>
      </div>
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      {siderVisible && (
        <aside
          style={{
            position: 'relative',
            width: siderWidth,
            flexShrink: 0,
            overflow: 'hidden',
            borderRight: BORDER,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              width: 4,
              height: '100%',
              cursor: 'ew-resize',
              zIndex: 100,
            }}
            onPointerDown={onResizeStart}
            onPointerMove={onResizeMove}
            onPointerUp={onResizeEnd}
          />
          <div style={{ flex: 1, overflowY: 'auto' }}>
            <ChatList refreshKey={chatListKey} onChanged={refreshChatList} />
          </div>
          <div style={{ padding: 8, borderTop: BORDER }}>
            <Dropdown
              trigger={['click']}
              placement="topLeft"
              menu={{
                items: [
                  { key: 'settings', icon: <SettingOutlined />, label: 'Settings', onClick: () => navigate('/settings') },
                  { key: 'archived', icon: <InboxOutlined />, label: 'Archived', onClick: () => navigate('/archived') },
                ],
              }}
            >
              <Button type="text" block icon={<EllipsisOutlined />} style={{ justifyContent: 'flex-start' }}>
                More
              </Button>
            </Dropdown>
          </div>
        </aside>
      )}

      <main style={{ flex: 1, minWidth: 0, position: 'relative', overflow: 'hidden' }}>
        <Outlet context={{ refreshChatList } satisfies LayoutContext} />
      </main>
      </div>
    </div>
  );
}

export default function App() {
  const navigate = useNavigate();
  useEffect(() => window.api.onNavigate((path) => navigate(path)), [navigate]);

  const [colorMode, setColorMode] = useState<'dark' | 'light'>(() =>
    localStorage.getItem('color-mode') === 'light' ? 'light' : 'dark',
  );

  useEffect(() => {
    document.documentElement.dataset.theme = colorMode;
    localStorage.setItem('color-mode', colorMode);
  }, [colorMode]);

  return (
    <ConfigProvider
      theme={{
        algorithm: (seed, map) => ({
          ...(colorMode === 'dark' ? theme.darkAlgorithm(seed, map) : theme.defaultAlgorithm(seed)),
          colorPrimary: '#B87333',
          colorLink: colorMode === 'dark' ? '#d69a60' : '#855021',
          colorLinkHover: colorMode === 'dark' ? '#e6b486' : '#a6642a',
          colorLinkActive: colorMode === 'dark' ? '#b87333' : '#653a17',
        }),
        token: { colorPrimary: '#B87333' },
        components: { Button: { primaryColor: '#17120e' } },
      }}
    >
      <AntdApp style={{ height: '100%' }}>
        <Routes>
          <Route path="/" element={<Navigate to="/chat" replace />} />
          <Route path="/settings/*" element={<SettingsPage colorMode={colorMode} onColorModeChange={setColorMode} />} />
          <Route element={<MainLayout colorMode={colorMode} onColorModeChange={setColorMode} />}>
            <Route path="/chat/:chatId?" element={<ChatView />} />
            <Route path="/archived" element={<ArchivedChats />} />
          </Route>
        </Routes>
      </AntdApp>
    </ConfigProvider>
  );
}
