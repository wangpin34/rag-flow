import { FileTextOutlined, ReloadOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { Alert, App, Button, Empty, Input, Modal, Select, Space, Spin, Typography } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import type { LayoutContext } from '../layout-context';
import { aiApiService } from '../lib/ai-api.service';
import { parseMarkdown } from '../lib/markdown';

const { Text } = Typography;

interface SourceChunk {
  source: string | null;
  chunkIndex: number;
  content: string;
  score: number;
}

interface MessageMeta {
  thinking?: string;
  sources?: SourceChunk[];
}

/** Parse <think>...</think> from a raw buffer accumulated during streaming. */
function parseThinkingFromRaw(raw: string): { thinking: string; response: string; inThinking: boolean } {
  const openIdx = raw.indexOf('<think>');
  if (openIdx === -1) return { thinking: '', response: raw, inThinking: false };
  const closeIdx = raw.indexOf('</think>', openIdx);
  if (closeIdx !== -1) {
    return {
      thinking: raw.slice(openIdx + 7, closeIdx).trim(),
      response: raw.slice(closeIdx + 8).trimStart(),
      inThinking: false,
    };
  }
  return { thinking: raw.slice(openIdx + 7), response: '', inThinking: true };
}

function getMessageMeta(msg: any): MessageMeta {
  try {
    return msg.metadata ? JSON.parse(msg.metadata) : {};
  } catch {
    return {};
  }
}

/** Display content for a message, stripping any <think> block that may be in old messages. */
function displayContent(msg: any): string {
  const meta = getMessageMeta(msg);
  if (meta.thinking !== undefined) return msg.content;
  return msg.content.replace(/<think>[\s\S]*?<\/think>/g, '').trimStart();
}

const shortName = (src: string | null): string => {
  if (!src) return 'Unknown';
  const parts = src.replace(/\\/g, '/').split('/');
  const name = parts[parts.length - 1];
  return name.length > 20 ? name.slice(0, 18) + '…' : name;
};

const formatTime = (timestamp: string) => {
  const diff = Date.now() - new Date(timestamp).getTime();
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return 'just now';
};

const ThinkingIcon = () => (
  <QuestionCircleOutlined style={{ marginRight: 4, fontSize: 13 }} />
);

export default function ChatView() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { refreshChatList } = useOutletContext<LayoutContext>();
  const { chatId: chatIdParam } = useParams();
  const chatId = chatIdParam ? Number(chatIdParam) : null;

  const [currentChat, setCurrentChat] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const chatRef = useRef<any>(null);
  const messagesRef = useRef<any[]>([]);
  const messagesContainer = useRef<HTMLDivElement>(null);

  const [userInput, setUserInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMessage, setStreamingMessage] = useState('');
  const [streamingThinking, setStreamingThinking] = useState('');
  const [isThinkingPhase, setIsThinkingPhase] = useState(false);

  const [models, setModels] = useState<any[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<number | null>(null);
  const [collections, setCollections] = useState<any[]>([]);
  const [selectedKbId, setSelectedKbId] = useState<number | null>(null);

  const [apiKeyOpen, setApiKeyOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const pendingApiCall = useRef<((key: string) => Promise<void>) | null>(null);

  const [selectedSource, setSelectedSource] = useState<{ src: SourceChunk; idx: number } | null>(null);

  const updateChat = (chat: any) => {
    chatRef.current = chat;
    setCurrentChat(chat);
  };
  const updateMessages = (list: any[]) => {
    messagesRef.current = list;
    setMessages(list);
  };
  const pushMessage = (m: any) => updateMessages([...messagesRef.current, m]);

  const modelOptions = useMemo(
    () =>
      models
        .filter((m) => m.modelType === 'chat' && m.isActive && m.provider?.isActive)
        .map((m) => ({ label: `${m.provider?.name ?? ''}/${m.displayName || m.name}`, value: m.id })),
    [models],
  );
  const kbOptions = useMemo(
    () => collections.map((c) => ({ label: c.name, value: c.id })),
    [collections],
  );

  // Initial load of models, last used model and knowledge bases
  useEffect(() => {
    (async () => {
      let loaded: any[] = [];
      try {
        loaded = await window.api.model.findAll({ includeInactive: false });
        setModels(loaded);
      } catch (error) {
        console.error('Error loading models:', error);
        message.error('Failed to load models');
      }
      try {
        const lastModelId = await window.api.settings.getLastUsedModelId();
        const chatModels = loaded.filter(
          (m) => m.modelType === 'chat' && m.isActive && m.provider?.isActive,
        );
        setSelectedModelId((current) => {
          if (current) return current;
          if (lastModelId && loaded.some((m) => m.id === lastModelId)) return lastModelId;
          return chatModels.length > 0 ? chatModels[0].id : null;
        });
      } catch (error) {
        console.error('Error loading last used model:', error);
      }
      try {
        setCollections(await window.api.collection.findAll());
      } catch {
        /* non-critical */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      const el = messagesContainer.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingMessage, streamingThinking, scrollToBottom]);

  // Load chat when route changes (skip chats created locally, already in state)
  useEffect(() => {
    if (!chatId) {
      updateChat(null);
      updateMessages([]);
      return;
    }
    if (chatRef.current?.id === chatId) return;
    let cancelled = false;
    (async () => {
      try {
        const chat = await window.api.chat.findById(chatId);
        if (cancelled || !chat) return;
        updateChat(chat);
        updateMessages(chat.messages || []);
        setSelectedModelId(chat.model?.isActive === false ? null : chat.modelId);
        setSelectedKbId(chat.collectionId ?? null);
      } catch (error) {
        console.error('Error loading chat:', error);
        message.error('Failed to load chat');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId]);

  const handleKbChange = async (kbId: number | null | undefined) => {
    const value = kbId ?? null;
    setSelectedKbId(value);
    if (!chatRef.current) return;
    try {
      await window.api.chat.update(chatRef.current.id, { collectionId: value });
      chatRef.current.collectionId = value;
    } catch {
      message.error('Failed to update knowledge base');
    }
  };

  const handleModelChange = async (modelId: number) => {
    setSelectedModelId(modelId);
    try {
      await window.api.settings.setLastUsedModelId(modelId);
      if (chatRef.current) {
        await window.api.chat.update(chatRef.current.id, { modelId });
        chatRef.current.modelId = modelId;
        refreshChatList();
      }
    } catch (error) {
      console.error('Error updating model:', error);
      message.error('Failed to update model');
    }
  };

  const createNewChat = async () => {
    if (!selectedModelId) {
      message.error('Please select a model first');
      return null;
    }
    try {
      const chat = await window.api.chat.create({ title: 'New Chat', modelId: selectedModelId });
      if (selectedKbId) {
        await window.api.chat.update(chat.id, { collectionId: selectedKbId });
        chat.collectionId = selectedKbId;
      }
      updateChat(chat);
      refreshChatList();
      navigate(`/chat/${chat.id}`);
      return chat;
    } catch (error) {
      console.error('Error creating chat:', error);
      message.error('Failed to create chat');
      return null;
    }
  };

  const resetStreaming = () => {
    setIsStreaming(false);
    setStreamingMessage('');
    setStreamingThinking('');
    setIsThinkingPhase(false);
  };

  const getAIResponse = async (userMessage: string, apiKey?: string, customHistory?: any[]) => {
    resetStreaming();
    setIsStreaming(true);
    let rawBuffer = '';
    let sourceChunks: SourceChunk[] = [];

    try {
      const model = models.find((m) => m.id === selectedModelId);
      if (!model) throw new Error('Model not found');

      const history = customHistory || messagesRef.current;
      const conversationMessages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }> = history
        .filter((m) => m.role !== 'system')
        .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

      // Inject KB context as a system message when a knowledge base is attached
      if (selectedKbId) {
        try {
          const chunks: SourceChunk[] = await window.api.collection.retrieveChunks(selectedKbId, userMessage, 4);
          if (chunks.length > 0) {
            sourceChunks = chunks;
            const context = chunks
              .map((c, i) => `[${i + 1}] ${c.source ? `(${c.source}) ` : ''}${c.content}`)
              .join('\n\n');
            conversationMessages.unshift({
              role: 'system',
              content: `Use the following context excerpts to answer the user's question. If the context does not contain relevant information, answer from your general knowledge.\n\n${context}`,
            });
          }
        } catch {
          // Non-critical — continue without context
        }
      }

      const resolvedApiKey = apiKey || model.provider.apiKey || undefined;
      await aiApiService.chatStream(
        model.provider.name,
        model.provider.apiEndpoint || '',
        model.name,
        conversationMessages,
        (chunk: string) => {
          rawBuffer += chunk;
          const parsed = parseThinkingFromRaw(rawBuffer);
          setStreamingThinking(parsed.thinking);
          setStreamingMessage(parsed.response);
          setIsThinkingPhase(parsed.inThinking);
        },
        resolvedApiKey,
      );

      const finalParsed = parseThinkingFromRaw(rawBuffer);
      const metaObj: Record<string, any> = {};
      if (finalParsed.thinking) metaObj.thinking = finalParsed.thinking;
      if (sourceChunks.length > 0) metaObj.sources = sourceChunks;

      const assistantMessage = await window.api.chat.addMessage({
        chatId: chatRef.current.id,
        role: 'assistant',
        content: finalParsed.response || rawBuffer,
        metadata: Object.keys(metaObj).length > 0 ? metaObj : undefined,
      });
      pushMessage(assistantMessage);
      resetStreaming();
    } catch (error: any) {
      resetStreaming();
      if (error.message?.includes('API key') && !apiKey) {
        pendingApiCall.current = (key) => getAIResponse(userMessage, key, customHistory);
        setApiKeyOpen(true);
      } else {
        message.error(`Failed to get AI response: ${error.message || 'Unknown error'}`);
        const errorMessage = await window.api.chat.addMessage({
          chatId: chatRef.current.id,
          role: 'assistant',
          content: `Error: ${error.message || 'Failed to get response from AI'}`,
        });
        pushMessage(errorMessage);
      }
    }
  };

  const handleSendMessage = async () => {
    const content = userInput.trim();
    if (!content || isLoading) return;

    if (!chatRef.current) {
      const chat = await createNewChat();
      if (!chat) return;
    }

    try {
      setIsLoading(true);
      const userMessage = await window.api.chat.addMessage({
        chatId: chatRef.current.id,
        role: 'user',
        content,
      });
      pushMessage(userMessage);
      setUserInput('');

      // Auto-generate title from first message
      if (messagesRef.current.length === 1) {
        const title = content.slice(0, 50) + (content.length > 50 ? '...' : '');
        await window.api.chat.update(chatRef.current.id, { title });
        updateChat({ ...chatRef.current, title });
        refreshChatList();
      }

      await getAIResponse(content);
    } catch (error) {
      console.error('Error sending message:', error);
      message.error('Failed to send message');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRetry = async (userMessage: any) => {
    if (isLoading || isStreaming) return;
    try {
      setIsLoading(true);
      const idx = messagesRef.current.findIndex((m) => m.id === userMessage.id);
      if (idx === -1) return;
      // The AI only sees messages up to the retry point
      await getAIResponse(userMessage.content, undefined, messagesRef.current.slice(0, idx + 1));
      refreshChatList();
    } catch (error) {
      console.error('Error retrying message:', error);
      message.error('Failed to retry message');
    } finally {
      setIsLoading(false);
    }
  };

  const handleApiKeySubmit = async () => {
    const key = apiKeyInput.trim();
    if (!key) {
      message.error('Please enter an API key');
      return;
    }
    setApiKeyOpen(false);
    const call = pendingApiCall.current;
    if (!call) return;
    setIsLoading(true);
    try {
      await call(key);
    } finally {
      setIsLoading(false);
      pendingApiCall.current = null;
      setApiKeyInput('');
    }
  };

  return (
    <div className="chat-view">
      <div className="chat-header">
        <Text strong>{currentChat?.title || 'New Chat'}</Text>
      </div>

      {currentChat?.model?.isActive === false && currentChat.modelId !== selectedModelId && (
        <Alert
          type="warning"
          showIcon
          banner
          message="The model used by this chat is no longer available. Select another model to continue."
        />
      )}

      <div className="messages-container" ref={messagesContainer}>
        {messages.length === 0 && (
          <Empty
            description="No messages yet. Start a conversation!"
            style={{ marginTop: 100 }}
          />
        )}

        {messages.map((m) => {
          const meta = getMessageMeta(m);
          return (
            <div key={m.id} className="message-wrapper">
              <div className={`message message-${m.role}`}>
                <div className="message-header">
                  <Text strong>{m.role === 'user' ? 'You' : 'Assistant'}</Text>
                  <Space align="center" size={8}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {formatTime(m.createdAt)}
                    </Text>
                    {m.role === 'user' && !isLoading && (
                      <Button
                        type="text"
                        size="small"
                        icon={<ReloadOutlined />}
                        onClick={() => handleRetry(m)}
                        style={{ padding: '2px 4px' }}
                      >
                        Retry
                      </Button>
                    )}
                  </Space>
                </div>

                {m.role === 'assistant' && meta.thinking && (
                  <details className="thinking-block" open>
                    <summary className="thinking-summary">
                      <ThinkingIcon />
                      Thinking process
                    </summary>
                    <div
                      className="thinking-content markdown-body"
                      dangerouslySetInnerHTML={{ __html: parseMarkdown(meta.thinking) }}
                    />
                  </details>
                )}

                <div
                  className="message-content markdown-body"
                  dangerouslySetInnerHTML={{ __html: parseMarkdown(displayContent(m)) }}
                />

                {m.role === 'assistant' && !!meta.sources?.length && (
                  <div className="sources-row">
                    <span className="sources-row-label">Sources:</span>
                    {meta.sources.map((src, idx) => (
                      <button
                        key={idx}
                        className="source-chip"
                        onClick={() => setSelectedSource({ src, idx })}
                        title={src.source || 'Unknown source'}
                      >
                        <FileTextOutlined className="source-chip-icon" />
                        <span className="source-chip-index">[{idx + 1}]</span>
                        <span className="source-chip-name">{shortName(src.source)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isStreaming || (isLoading && (streamingMessage || streamingThinking)) ? (
          <div className="message-wrapper">
            <div className="message message-assistant">
              <div className="message-header">
                <Text strong>Assistant</Text>
              </div>
              {streamingThinking && (
                <details className="thinking-block" open>
                  <summary className="thinking-summary">
                    {isThinkingPhase ? (
                      <Spin size="small" style={{ marginRight: 6 }} />
                    ) : (
                      <ThinkingIcon />
                    )}
                    {isThinkingPhase ? 'Thinking...' : 'Thinking process'}
                  </summary>
                  <div
                    className="thinking-content markdown-body"
                    dangerouslySetInnerHTML={{ __html: parseMarkdown(streamingThinking) }}
                  />
                </details>
              )}
              {(streamingMessage || !isThinkingPhase) && (
                <div className="message-content markdown-body">
                  <span dangerouslySetInnerHTML={{ __html: parseMarkdown(streamingMessage) }} />
                  <span className="streaming-cursor">▊</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          isLoading && (
            <div className="message-wrapper">
              <div className="message message-assistant">
                <div className="message-header">
                  <Text strong>Assistant</Text>
                </div>
                <div className="message-content">
                  <Spin size="small" />
                  <Text type="secondary" style={{ marginLeft: 8 }}>
                    Thinking...
                  </Text>
                </div>
              </div>
            </div>
          )
        )}
      </div>

      <div className="input-container">
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Input.TextArea
            value={userInput}
            onChange={(e) => setUserInput(e.target.value)}
            placeholder="Type your message..."
            rows={3}
            disabled={isLoading || !selectedModelId}
            onPressEnter={(e) => {
              if (e.shiftKey) return;
              e.preventDefault();
              handleSendMessage();
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Space size={6} style={{ minWidth: 0 }}>
              <Select
                size="small"
                value={selectedKbId ?? undefined}
                options={kbOptions}
                placeholder="No knowledge base"
                allowClear
                style={{ width: 150 }}
                onChange={handleKbChange}
              />
              <Select
                size="small"
                value={selectedModelId ?? undefined}
                options={modelOptions}
                placeholder="Select Model"
                style={{ width: 180 }}
                showSearch
                optionFilterProp="label"
                popupMatchSelectWidth={false}
                onChange={handleModelChange}
              />
            </Space>
            <Button
              size="small"
              type="primary"
              disabled={!userInput.trim() || isLoading || !selectedModelId}
              loading={isLoading}
              onClick={handleSendMessage}
            >
              Send
            </Button>
          </div>
        </Space>
      </div>

      <Modal
        open={apiKeyOpen}
        title="API Key Required"
        okText="Submit"
        onOk={handleApiKeySubmit}
        onCancel={() => setApiKeyOpen(false)}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Text>This provider requires an API key. Please enter your API key:</Text>
          <Input.Password
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder="Enter API key"
            onPressEnter={handleApiKeySubmit}
          />
        </Space>
      </Modal>

      <Modal
        open={!!selectedSource}
        title={selectedSource ? `Chunk [${selectedSource.idx + 1}]` : 'Source'}
        footer={null}
        width={560}
        onCancel={() => setSelectedSource(null)}
      >
        {selectedSource && (
          <>
            <div className="source-modal-meta">
              <div className="source-modal-row">
                <span className="source-modal-key">File</span>
                <span className="source-modal-value">{selectedSource.src.source || 'Unknown'}</span>
              </div>
              <div className="source-modal-row">
                <span className="source-modal-key">Chunk #</span>
                <span className="source-modal-value"># {selectedSource.src.chunkIndex}</span>
              </div>
              <div className="source-modal-row">
                <span className="source-modal-key">Relevance</span>
                <span className="source-modal-value source-modal-score">
                  {((1 - selectedSource.src.score) * 100).toFixed(1)}%
                </span>
              </div>
            </div>
            <div className="source-modal-divider" />
            <div className="source-modal-content">{selectedSource.src.content}</div>
          </>
        )}
      </Modal>
    </div>
  );
}
