import { DeleteOutlined, InboxOutlined, UndoOutlined } from '@ant-design/icons';
import { App, Button, Empty, List, Popconfirm, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import type { LayoutContext } from '../layout-context';

interface ArchivedChat {
  id: number;
  title: string;
  preview: string;
  updatedAt: Date;
}

export default function ArchivedChats() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { refreshChatList } = useOutletContext<LayoutContext>();
  const [chats, setChats] = useState<ArchivedChat[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await window.api.chat.findAll(1, 200, true);
      setChats(
        response.chats.map((chat: any) => {
          const content: string | undefined = chat.messages?.[0]?.content;
          return {
            id: chat.id,
            title: chat.title,
            preview: content ? content.slice(0, 80) + (content.length > 80 ? '...' : '') : 'No messages yet',
            updatedAt: new Date(chat.updatedAt),
          };
        }),
      );
    } catch (error) {
      console.error('Error loading archived chats:', error);
      message.error('Failed to load archived chats');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  const unarchive = async (id: number) => {
    try {
      await window.api.chat.update(id, { isArchived: false });
      await load();
      refreshChatList();
    } catch (error) {
      console.error('Error unarchiving chat:', error);
      message.error('Failed to unarchive chat');
    }
  };

  const remove = async (id: number) => {
    try {
      await window.api.chat.delete(id);
      await load();
    } catch (error) {
      console.error('Error deleting chat:', error);
      message.error('Failed to delete chat');
    }
  };

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '24px 32px' }}>
      <Typography.Title level={4} style={{ marginTop: 0 }}>
        <InboxOutlined style={{ marginRight: 8 }} />
        Archived chats
      </Typography.Title>
      {!loading && chats.length === 0 ? (
        <Empty description="No archived chats" style={{ marginTop: 80 }} />
      ) : (
        <List
          loading={loading}
          dataSource={chats}
          renderItem={(chat) => (
            <List.Item
              key={chat.id}
              style={{ cursor: 'pointer' }}
              onClick={() => navigate(`/chat/${chat.id}`)}
              actions={[
                <Button
                  key="unarchive"
                  size="small"
                  icon={<UndoOutlined />}
                  onClick={(e) => {
                    e.stopPropagation();
                    unarchive(chat.id);
                  }}
                >
                  Unarchive
                </Button>,
                <Popconfirm
                  key="delete"
                  title="Delete this chat?"
                  description="The chat and its messages will be permanently deleted."
                  okText="Delete"
                  okButtonProps={{ danger: true }}
                  onConfirm={(e) => {
                    e?.stopPropagation();
                    remove(chat.id);
                  }}
                  onCancel={(e) => e?.stopPropagation()}
                >
                  <Button size="small" danger icon={<DeleteOutlined />} onClick={(e) => e.stopPropagation()}>
                    Delete
                  </Button>
                </Popconfirm>,
              ]}
            >
              <List.Item.Meta
                title={chat.title}
                description={`${chat.preview} · ${chat.updatedAt.toLocaleString()}`}
              />
            </List.Item>
          )}
        />
      )}
    </div>
  );
}
