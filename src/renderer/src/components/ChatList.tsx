import { InboxOutlined, MessageOutlined, MoreOutlined, PushpinFilled, PushpinOutlined } from '@ant-design/icons';
import { App, Button, Dropdown, Empty, List, Tag } from 'antd';
import { useEffect, useState } from 'react';
import { useMatch, useNavigate } from 'react-router-dom';

interface Chat {
  id: number;
  title: string;
  preview: string;
  updatedAt: Date;
  disabled: boolean;
  isPinned: boolean;
}

interface Props {
  refreshKey: number;
  onChanged: () => void;
}

export default function ChatList({ refreshKey, onChanged }: Props) {
  const { message } = App.useApp();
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
              disabled: chat.model?.isActive === false,
              isPinned: chat.isPinned,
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

  const updateChat = async (chat: Chat, data: { isPinned?: boolean; isArchived?: boolean }) => {
    try {
      await window.api.chat.update(chat.id, data);
      if (data.isArchived && selectedChatId === chat.id) navigate('/chat');
      onChanged();
    } catch (error) {
      console.error('Error updating chat:', error);
      message.error('Failed to update chat');
    }
  };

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
            background: selectedChatId === chat.id ? 'rgba(184,115,51,0.16)' : undefined,
            opacity: chat.disabled ? 0.55 : undefined,
          }}
          actions={[
            <Dropdown
              key="more"
              trigger={['click']}
              menu={{
                items: [
                  {
                    key: 'pin',
                    icon: chat.isPinned ? <PushpinFilled /> : <PushpinOutlined />,
                    label: chat.isPinned ? 'Unpin' : 'Pin',
                    onClick: ({ domEvent }) => {
                      domEvent.stopPropagation();
                      updateChat(chat, { isPinned: !chat.isPinned });
                    },
                  },
                  {
                    key: 'archive',
                    icon: <InboxOutlined />,
                    label: 'Archive',
                    onClick: ({ domEvent }) => {
                      domEvent.stopPropagation();
                      updateChat(chat, { isArchived: true });
                    },
                  },
                ],
              }}
            >
              <Button
                type="text"
                size="small"
                icon={<MoreOutlined />}
                title="Chat actions"
                onClick={(e) => e.stopPropagation()}
              />
            </Dropdown>,
          ]}
        >
          <List.Item.Meta
            avatar={chat.isPinned ? <PushpinFilled style={{ color: '#B87333' }} /> : <MessageOutlined />}
            title={
              <>
                {chat.title}
                {chat.disabled && (
                  <Tag style={{ marginLeft: 8 }} title="The model of this chat is no longer available">
                    Disabled
                  </Tag>
                )}
              </>
            }
            description={chat.preview}
          />
        </List.Item>
      )}
    />
  );
}
