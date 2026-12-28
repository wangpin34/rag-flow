import { MessageOutlined } from '@ant-design/icons';
import { Empty, List } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate, useMatch } from 'react-router-dom';

interface Chat {
  id: number;
  title: string;
  preview: string;
  updatedAt: Date;
}

interface Props {
  refreshKey: number;
}

export default function ChatList({ refreshKey }: Props) {
  const navigate = useNavigate();
  const match = useMatch('/chat/:chatId');
  const selectedChatId = match?.params.chatId ? Number(match.params.chatId) : null;
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const response = await window.api.chat.findAll(1, 50);
        if (cancelled) return;
        setChats(
          response.chats.map((chat: any) => {
            let preview = 'No messages yet';
            if (chat.messages && chat.messages.length > 0) {
              const content: string = chat.messages[0].content;
              preview = content.slice(0, 60) + (content.length > 60 ? '...' : '');
            }
            return {
              id: chat.id,
              title: chat.title,
              preview,
              updatedAt: new Date(chat.updatedAt),
            };
          }),
        );
      } catch (error) {
        console.error('Error loading chats:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (!loading && chats.length === 0) {
    return <Empty description="No chats yet" style={{ marginTop: 60 }} />;
  }

  return (
    <List
      loading={loading}
      dataSource={chats}
      renderItem={(chat) => (
        <List.Item
          key={chat.id}
          onClick={() => navigate(`/chat/${chat.id}`)}
          style={{
            cursor: 'pointer',
            padding: '10px 16px',
            background: selectedChatId === chat.id ? 'rgba(255,255,255,0.08)' : undefined,
          }}
        >
          <List.Item.Meta
            avatar={<MessageOutlined />}
            title={chat.title}
            description={chat.preview}
          />
        </List.Item>
      )}
    />
  );
}
