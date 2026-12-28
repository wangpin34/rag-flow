import {
  EditOutlined,
  InfoCircleOutlined,
  MenuFoldOutlined,
  QuestionCircleOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { App as AntdApp, Button, ConfigProvider, Space, theme } from 'antd';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import ChatList from './components/ChatList';
import type { LayoutContext } from './layout-context';
import ChatView from './pages/ChatView';
import SettingsPage from './pages/SettingsPage';

const BORDER = '1px solid var(--app-border)';

function MainLayout() {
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
    <div style={{ display: 'flex', height: '100vh' }}>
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
          <div
            style={{
              padding: '12px 16px 8px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <Button
              shape="circle"
              icon={<MenuFoldOutlined />}
              title="Hide sidebar"
              onClick={() => setSiderVisible(false)}
            />
            <Button
              shape="circle"
              type="primary"
              icon={<EditOutlined />}
              title="New Chat"
              onClick={() => navigate('/chat')}
            />
          </div>
          <div style={{ padding: '4px 16px 12px' }}>
            <Button
              block
              icon={<SettingOutlined />}
              onClick={() => navigate('/settings')}
              style={{ justifyContent: 'flex-start' }}
            >
              Settings
            </Button>
          </div>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            <ChatList refreshKey={chatListKey} />
          </div>
          <div style={{ padding: 8, borderTop: BORDER }}>
            <Space direction="vertical" size={4} style={{ width: '100%' }}>
              <Button type="text" block icon={<InfoCircleOutlined />} onClick={() => console.log('About clicked')}>
                About
              </Button>
              <Button type="text" block icon={<QuestionCircleOutlined />} onClick={() => console.log('Help clicked')}>
                Help
              </Button>
            </Space>
          </div>
        </aside>
      )}

      <main style={{ flex: 1, minWidth: 0, position: 'relative', overflow: 'hidden' }}>
        {!siderVisible && (
          <div style={{ position: 'absolute', top: 12, left: 12, zIndex: 10 }}>
            <Button
              shape="circle"
              icon={<MenuFoldOutlined rotate={180} />}
              title="Show sidebar"
              onClick={() => setSiderVisible(true)}
            />
          </div>
        )}
        <Outlet context={{ refreshChatList } satisfies LayoutContext} />
      </main>
    </div>
  );
}

export default function App() {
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
          <Route element={<MainLayout />}>
            <Route path="/chat/:chatId?" element={<ChatView />} />
          </Route>
        </Routes>
      </AntdApp>
    </ConfigProvider>
  );
}
