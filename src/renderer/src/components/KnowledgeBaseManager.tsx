import { CloudUploadOutlined, PlusOutlined } from '@ant-design/icons';
import {
    App,
    Button,
    Divider,
    Empty,
    Form,
    Input,
    InputNumber,
    Modal,
    Select,
    Space,
    Spin,
    Switch,
    Table,
    Tabs,
    Tag,
    Typography,
} from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const { Text } = Typography;

const BORDER = '1px solid rgba(255,255,255,0.1)';
const FILE_ACCEPT = '.txt,.md,.json,.csv,.html,.xml';
const preStyle = {
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-all',
  fontSize: 13,
  fontFamily: 'monospace',
  margin: 0,
  lineHeight: 1.6,
} as const;

const strategyOptions = [
  { label: 'Paragraph — split on blank lines', value: 'paragraph' },
  { label: 'Fixed Size — sliding window of N chars', value: 'fixed-size' },
  { label: 'Sentence — split on sentence boundaries', value: 'sentence' },
];

type ConfigForm = {
  parser: { strategy: 'paragraph' | 'fixed-size' | 'sentence'; chunkSize: number; chunkOverlap: number };
  embeddingModelId: number | null;
  rerankModelId: number | null;
  autoProcess: boolean;
  retrieveTopK: number;
};

const defaultConfig: ConfigForm = {
  parser: { strategy: 'paragraph', chunkSize: 1000, chunkOverlap: 200 },
  embeddingModelId: null,
  rerankModelId: null,
  autoProcess: false,
  retrieveTopK: 4,
};

const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

const plural = (n: number, word: string) => `${n} ${word}${n !== 1 ? 's' : ''}`;

export default function KnowledgeBaseManager() {
  const { message } = App.useApp();

  // KB list
  const [loading, setLoading] = useState(false);
  const [collections, setCollections] = useState<any[]>([]);
  const [selectedKb, setSelectedKb] = useState<any>(null);
  const [detailTab, setDetailTab] = useState('files');

  // Create
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<{ name: string; description: string; files: File[] }>({
    name: '',
    description: '',
    files: [],
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addFileInputRef = useRef<HTMLInputElement>(null);

  // Files tab
  const [docsLoading, setDocsLoading] = useState(false);
  const [documents, setDocuments] = useState<any[]>([]);
  const [processingAll, setProcessingAll] = useState(false);
  const [processingDocIds, setProcessingDocIds] = useState<Set<number>>(new Set());
  const [embedProgress, setEmbedProgress] = useState<Map<number, { current: number; total: number }>>(new Map());

  // Chunks tab
  const [chunksDocId, setChunksDocId] = useState<number | null>(null);
  const [chunks, setChunks] = useState<any[]>([]);
  const [chunksLoading, setChunksLoading] = useState(false);

  // Config tab
  const [configSaving, setConfigSaving] = useState(false);
  const [configForm, setConfigForm] = useState<ConfigForm>(defaultConfig);
  const [embeddingModels, setEmbeddingModels] = useState<any[]>([]);
  const [chatModels, setChatModels] = useState<any[]>([]);

  // Retrieve tab
  const [retrieveQuery, setRetrieveQuery] = useState('');
  const [retrieveTopK, setRetrieveTopK] = useState(10);
  const [retrieving, setRetrieving] = useState(false);
  const [retrieveResults, setRetrieveResults] = useState<any[] | null>(null);

  const modelLabel = (m: any) => ({ label: `${m.displayName ?? m.name} (${m.provider?.name ?? ''})`, value: m.id });
  const embeddingModelOptions = useMemo(() => embeddingModels.map(modelLabel), [embeddingModels]);
  const chatModelOptions = useMemo(() => chatModels.map(modelLabel), [chatModels]);
  const chunkFileOptions = useMemo(
    () =>
      documents
        .filter((d) => d.parsed)
        .map((d) => ({ label: d.source ?? 'Document ' + d.id, value: d.id })),
    [documents],
  );

  // ── Load ──
  const loadCollections = useCallback(async () => {
    setLoading(true);
    try {
      const list = await window.api.collection.findAll();
      setCollections(list);
      return list as any[];
    } catch {
      message.error('Failed to load knowledge bases');
      return [] as any[];
    } finally {
      setLoading(false);
    }
  }, [message]);

  const loadDocs = async (kbId: number) => {
    setDocsLoading(true);
    try {
      setDocuments(await window.api.collection.getDocumentsWithStatus(kbId));
    } catch {
      message.error('Failed to load files');
    } finally {
      setDocsLoading(false);
    }
  };

  const loadModels = async () => {
    try {
      const [emb, chat] = await Promise.all([
        window.api.model.findEmbeddingModels(false),
        window.api.model.findChatModels(false),
      ]);
      setEmbeddingModels(emb);
      setChatModels(chat);
    } catch {
      /* non-critical */
    }
  };

  const loadConfig = async (kbId: number) => {
    const cfg = await window.api.collection.getConfig(kbId);
    setConfigForm({
      parser: { ...cfg.parser },
      embeddingModelId: cfg.embeddingModelId,
      rerankModelId: cfg.rerankModelId,
      autoProcess: cfg.autoProcess,
      retrieveTopK: (cfg as { retrieveTopK?: number }).retrieveTopK ?? 4,
    });
  };

  const loadChunks = async (docId: number | null | undefined) => {
    setChunksDocId(docId ?? null);
    if (!docId) {
      setChunks([]);
      return;
    }
    setChunksLoading(true);
    try {
      const detail = await window.api.collection.getDocumentDetail(docId);
      setChunks(detail?.chunks ?? []);
    } catch {
      message.error('Failed to load chunks');
    } finally {
      setChunksLoading(false);
    }
  };

  const selectKb = async (kb: any) => {
    setSelectedKb(kb);
    setChunksDocId(null);
    setChunks([]);
    setRetrieveQuery('');
    setRetrieveResults(null);
    await Promise.all([loadDocs(kb.id), loadConfig(kb.id), loadModels()]);
  };

  // Reload the list and re-point selectedKb at the refreshed record (updates file counts)
  const refreshKb = async (kbId: number) => {
    const list = await loadCollections();
    const updated = list.find((c) => c.id === kbId);
    if (updated) setSelectedKb(updated);
  };

  const refreshDocs = async () => {
    if (!selectedKb) return;
    await loadDocs(selectedKb.id);
    await refreshKb(selectedKb.id);
  };

  useEffect(() => {
    loadCollections();
    const cleanup = window.api.collection.onEmbedProgress(({ documentId, current, total }) => {
      setEmbedProgress((prev) => new Map(prev).set(documentId, { current, total }));
      if (current === total) {
        setTimeout(() => {
          setEmbedProgress((prev) => {
            const next = new Map(prev);
            next.delete(documentId);
            return next;
          });
        }, 1500);
      }
    });
    return cleanup;
  }, [loadCollections]);

  // ── Create / add files ──
  const importFiles = async (kbId: number, files: File[], cfg: any) => {
    for (const file of files) {
      const content = await file.text();
      const doc = await window.api.collection.addDocument(kbId, { content, fileName: file.name });
      if (cfg.autoProcess) await window.api.collection.processDocument(doc.id, cfg).catch(() => {});
    }
  };

  const handleCreate = async () => {
    if (!form.name.trim()) {
      message.warning('Name is required');
      return;
    }
    setCreating(true);
    try {
      const kb = await window.api.collection.create({
        name: form.name.trim(),
        description: form.description.trim() || undefined,
      });
      const cfg = await window.api.collection.getConfig(kb.id);
      await importFiles(kb.id, form.files, cfg);
      message.success('Knowledge base created');
      setShowCreate(false);
      const list = await loadCollections();
      const fresh = list.find((c) => c.id === kb.id);
      if (fresh) await selectKb(fresh);
    } catch (err: any) {
      message.error(err?.message ?? 'Failed to create knowledge base');
    } finally {
      setCreating(false);
    }
  };

  const handleAddFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    if (!input.files || !selectedKb) return;
    const files = Array.from(input.files);
    input.value = '';
    const cfg = await window.api.collection.getConfig(selectedKb.id);
    await importFiles(selectedKb.id, files, cfg);
    await refreshDocs();
  };

  // ── Document actions ──
  const withProcessing = async (docId: number, fn: () => Promise<void>) => {
    setProcessingDocIds((prev) => new Set(prev).add(docId));
    try {
      await fn();
    } finally {
      setProcessingDocIds((prev) => {
        const next = new Set(prev);
        next.delete(docId);
        return next;
      });
    }
  };

  const handleProcessAll = async () => {
    if (!selectedKb) return;
    setProcessingAll(true);
    try {
      const cfg = await window.api.collection.getConfig(selectedKb.id);
      const result = await window.api.collection.processAll(selectedKb.id, cfg);
      const errPart = result.errors ? `, ${result.errors} error(s)` : '';
      message.success(`Processed ${result.processed} file(s)${errPart}`);
      await refreshDocs();
    } catch {
      message.error('Processing failed');
    } finally {
      setProcessingAll(false);
    }
  };

  const handleParseDoc = (docId: number) =>
    withProcessing(docId, async () => {
      try {
        const cfg = await window.api.collection.getConfig(selectedKb.id);
        await window.api.collection.parseDocument(docId, cfg.parser);
        await refreshDocs();
        if (chunksDocId === docId) await loadChunks(docId);
      } catch (err: any) {
        message.error(err?.message ?? 'Parse failed');
      }
    });

  const handleEmbedDoc = (docId: number) =>
    withProcessing(docId, async () => {
      try {
        const cfg = await window.api.collection.getConfig(selectedKb.id);
        if (!cfg.embeddingModelId) {
          message.warning('No embedding model configured — set it in the Config tab');
          return;
        }
        await window.api.collection.embedDocument(docId, cfg.embeddingModelId);
        await refreshDocs();
      } catch (err: any) {
        message.error(err?.message ?? 'Embedding failed');
      }
    });

  const handleRemoveDoc = async (docId: number) => {
    try {
      await window.api.collection.removeDocument(docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      if (chunksDocId === docId) {
        setChunksDocId(null);
        setChunks([]);
      }
      if (selectedKb) await refreshKb(selectedKb.id);
    } catch {
      message.error('Failed to remove file');
    }
  };

  const handleDeleteKb = async (kb: any) => {
    try {
      await window.api.collection.delete(kb.id);
      message.success('Knowledge base deleted');
      if (selectedKb?.id === kb.id) setSelectedKb(null);
      await loadCollections();
    } catch {
      message.error('Failed to delete knowledge base');
    }
  };

  const saveConfig = async () => {
    if (!selectedKb) return;
    setConfigSaving(true);
    try {
      await window.api.collection.setConfig(selectedKb.id, JSON.parse(JSON.stringify(configForm)));
      message.success('Configuration saved');
    } catch {
      message.error('Failed to save configuration');
    } finally {
      setConfigSaving(false);
    }
  };

  const handleRetrieve = async () => {
    if (!selectedKb) return;
    if (!retrieveQuery.trim()) {
      message.warning('Enter a query first');
      return;
    }
    setRetrieving(true);
    try {
      setRetrieveResults(
        await window.api.collection.retrieve(selectedKb.id, retrieveQuery.trim(), retrieveTopK),
      );
    } catch (err: any) {
      message.error(err?.message ?? 'Retrieval failed');
    } finally {
      setRetrieving(false);
    }
  };

  const setParser = (patch: Partial<ConfigForm['parser']>) =>
    setConfigForm((c) => ({ ...c, parser: { ...c.parser, ...patch } }));

  const tabPane: React.CSSProperties = { height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' };
  const tabScroll: React.CSSProperties = { flex: 1, overflowY: 'auto', padding: '0 20px 16px' };
  const tabToolbar: React.CSSProperties = { padding: '12px 20px 8px', flexShrink: 0 };

  const filesTab = (
    <div style={tabPane}>
      <div style={{ ...tabToolbar, display: 'flex', gap: 8, alignItems: 'center' }}>
        <Button size="small" icon={<CloudUploadOutlined />} onClick={() => addFileInputRef.current?.click()}>
          Add Files
        </Button>
        <input
          ref={addFileInputRef}
          type="file"
          multiple
          accept={FILE_ACCEPT}
          style={{ display: 'none' }}
          onChange={handleAddFileChange}
        />
        <Button size="small" type="primary" loading={processingAll} onClick={handleProcessAll}>
          Process All
        </Button>
      </div>
      <div style={tabScroll}>
        <Table
          size="small"
          rowKey="id"
          pagination={false}
          loading={docsLoading}
          dataSource={documents}
          columns={[
            { title: 'File', dataIndex: 'source', render: (v: string | null) => v ?? '—' },
            {
              title: 'Status',
              width: 200,
              render: (_: unknown, row: any) => {
                if (row.error) return <Tag color="error">Error</Tag>;
                const progress = embedProgress.get(row.id);
                return (
                  <Space size={4}>
                    <Tag color={row.parsed ? 'success' : 'default'}>
                      {row.parsed ? `${row.chunkCount} chunks` : 'Raw'}
                    </Tag>
                    <Tag color={progress ? 'warning' : row.embedded ? 'processing' : 'default'}>
                      {progress ? `${progress.current}/${progress.total}` : row.embedded ? 'Embedded' : 'No Vector'}
                    </Tag>
                  </Space>
                );
              },
            },
            {
              title: 'Added',
              dataIndex: 'createdAt',
              width: 100,
              render: (v: string) => new Date(v).toLocaleDateString(),
            },
            {
              title: 'Actions',
              width: 260,
              render: (_: unknown, row: any) => {
                const busy = processingDocIds.has(row.id);
                return (
                  <Space size={4}>
                    <Button
                      size="small"
                      loading={busy}
                      onClick={() => {
                        setDetailTab('chunks');
                        loadChunks(row.id);
                      }}
                    >
                      Chunks
                    </Button>
                    <Button size="small" loading={busy} onClick={() => handleParseDoc(row.id)}>
                      Parse
                    </Button>
                    <Button size="small" loading={busy} onClick={() => handleEmbedDoc(row.id)}>
                      Embed
                    </Button>
                    <Button size="small" type="link" danger onClick={() => handleRemoveDoc(row.id)}>
                      Remove
                    </Button>
                  </Space>
                );
              },
            },
          ]}
        />
      </div>
    </div>
  );

  const chunksTab = (
    <div style={tabPane}>
      <div style={tabToolbar}>
        <Select
          value={chunksDocId ?? undefined}
          options={chunkFileOptions}
          placeholder="Select a file to view its chunks"
          allowClear
          onChange={(v) => loadChunks(v)}
          style={{ width: '100%', maxWidth: 400 }}
        />
      </div>
      <div style={tabScroll}>
        {chunksLoading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
            <Spin size="large" />
          </div>
        ) : chunks.length ? (
          chunks.map((chunk) => (
            <div key={chunk.id} style={{ marginBottom: 12, border: BORDER, borderRadius: 6, overflow: 'hidden' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '8px 12px',
                  background: 'rgba(255,255,255,0.05)',
                  borderBottom: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <Tag style={{ margin: 0 }}>Chunk {chunk.chunkIndex + 1}</Tag>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {chunk.content.length} chars
                </Text>
              </div>
              <pre style={{ ...preStyle, padding: '12px 14px' }}>{chunk.content}</pre>
            </div>
          ))
        ) : (
          <Empty
            style={{ padding: 48 }}
            description={
              chunksDocId ? 'No chunks — run Parse on this file first' : 'Select a file above to view its chunks'
            }
          />
        )}
      </div>
    </div>
  );

  const configTab = (
    <div style={{ height: '100%', overflowY: 'auto' }}>
      <div style={{ padding: '16px 20px', maxWidth: 560 }}>
        <Form layout="horizontal" labelCol={{ flex: '160px' }}>
          <Divider titlePlacement="start" style={{ fontSize: 13, margin: '0 0 16px' }}>
            Parser
          </Divider>
          <Form.Item label="Strategy">
            <Select
              value={configForm.parser.strategy}
              options={strategyOptions}
              onChange={(strategy) => setParser({ strategy })}
            />
          </Form.Item>
          <Form.Item label="Chunk Size (chars)">
            <InputNumber
              value={configForm.parser.chunkSize}
              min={100}
              max={8192}
              step={100}
              style={{ width: '100%' }}
              onChange={(v) => setParser({ chunkSize: v ?? 1000 })}
            />
          </Form.Item>
          <Form.Item label="Chunk Overlap (chars)">
            <InputNumber
              value={configForm.parser.chunkOverlap}
              min={0}
              max={2048}
              step={50}
              style={{ width: '100%' }}
              onChange={(v) => setParser({ chunkOverlap: v ?? 0 })}
            />
          </Form.Item>
          <Divider titlePlacement="start" style={{ fontSize: 13, margin: '16px 0' }}>
            Embedding
          </Divider>
          <Form.Item label="Embedding Model">
            <Select
              value={configForm.embeddingModelId ?? undefined}
              options={embeddingModelOptions}
              placeholder="Select embedding model"
              allowClear
              onChange={(v) => setConfigForm({ ...configForm, embeddingModelId: v ?? null })}
            />
          </Form.Item>
          <Form.Item label="Rerank Model">
            <Select
              value={configForm.rerankModelId ?? undefined}
              options={chatModelOptions}
              placeholder="Optional — select rerank model"
              allowClear
              onChange={(v) => setConfigForm({ ...configForm, rerankModelId: v ?? null })}
            />
          </Form.Item>
          <Divider titlePlacement="start" style={{ fontSize: 13, margin: '16px 0' }}>
            Processing
          </Divider>
          <Form.Item label="Auto Process on Upload">
            <Switch
              checked={configForm.autoProcess}
              onChange={(autoProcess) => setConfigForm({ ...configForm, autoProcess })}
            />
          </Form.Item>
          <Divider titlePlacement="start" style={{ fontSize: 13, margin: '16px 0' }}>
            Retrieval
          </Divider>
          <Form.Item label="Top-K Chunks">
            <InputNumber
              value={configForm.retrieveTopK}
              min={1}
              max={20}
              step={1}
              style={{ width: '100%' }}
              onChange={(v) => setConfigForm({ ...configForm, retrieveTopK: v ?? 4 })}
            />
          </Form.Item>
          <div style={{ marginTop: 20 }}>
            <Button type="primary" loading={configSaving} onClick={saveConfig}>
              Save Configuration
            </Button>
          </div>
        </Form>
      </div>
    </div>
  );

  const retrieveTab = (
    <div style={tabPane}>
      <div style={{ ...tabToolbar, display: 'flex', gap: 8, alignItems: 'center' }}>
        <Input
          value={retrieveQuery}
          placeholder="Enter a query to retrieve relevant chunks…"
          onChange={(e) => setRetrieveQuery(e.target.value)}
          onPressEnter={handleRetrieve}
          style={{ flex: 1 }}
        />
        <Text type="secondary" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>
          Top K
        </Text>
        <InputNumber
          value={retrieveTopK}
          min={1}
          max={100}
          step={1}
          style={{ width: 80 }}
          onChange={(v) => setRetrieveTopK(v ?? 10)}
        />
        <Button type="primary" loading={retrieving} onClick={handleRetrieve}>
          Search
        </Button>
      </div>
      <div style={tabScroll}>
        {retrieving ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
            <Spin size="large" />
          </div>
        ) : retrieveResults === null ? (
          <Empty style={{ padding: 48 }} description="Enter a query and click Search to retrieve relevant chunks" />
        ) : retrieveResults.length === 0 ? (
          <Empty style={{ padding: 48 }} description="No results found" />
        ) : (
          <>
            <div style={{ padding: '8px 0 12px', fontSize: 12, opacity: 0.6 }}>
              {plural(retrieveResults.length, 'result')}
            </div>
            {retrieveResults.map((r, i) => (
              <div
                key={`${r.documentId}-${i}`}
                style={{ marginBottom: 16, border: BORDER, borderRadius: 6, overflow: 'hidden' }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '8px 14px',
                    background: 'rgba(255,255,255,0.05)',
                    borderBottom: '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <Tag color="processing" style={{ margin: 0 }}>
                      #{i + 1}
                    </Tag>
                    <Text
                      ellipsis
                      style={{ fontSize: 13 }}
                      title={r.source ?? undefined}
                    >
                      {r.source ?? 'Unknown file'}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 12, flexShrink: 0 }}>
                      {plural(r.chunkCount, 'chunk')}
                    </Text>
                  </div>
                  <Tag color="success" style={{ margin: 0, flexShrink: 0 }}>
                    score {(1 / (1 + r.score)).toFixed(4)}
                  </Tag>
                </div>
                {r.chunks && r.chunks.length ? (
                  r.chunks.map((chunk: any) => (
                    <div key={chunk.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '5px 14px',
                          background: 'rgba(255,255,255,0.02)',
                        }}
                      >
                        <Tag style={{ margin: 0, fontSize: 11 }}>Chunk {chunk.chunkIndex + 1}</Tag>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          {chunk.content.length} chars
                        </Text>
                      </div>
                      <pre style={{ ...preStyle, padding: '10px 14px' }}>{chunk.content}</pre>
                    </div>
                  ))
                ) : (
                  <pre style={{ ...preStyle, padding: '12px 14px' }}>{r.chunkContent}</pre>
                )}
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      <div style={{ display: 'flex', flex: 1, height: '100%', overflow: 'hidden' }}>
        {/* Left: KB list */}
        <div
          style={{
            width: 220,
            flexShrink: 0,
            borderRight: '1px solid rgba(255,255,255,0.09)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '12px 12px 8px', flexShrink: 0 }}>
            <Button
              type="primary"
              block
              size="small"
              icon={<PlusOutlined />}
              onClick={() => {
                setForm({ name: '', description: '', files: [] });
                setShowCreate(true);
              }}
            >
              Add Knowledge Base
            </Button>
          </div>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {loading ? (
              <div style={{ padding: 20, textAlign: 'center' }}>
                <Spin size="small" />
              </div>
            ) : !collections.length ? (
              <Empty description="No knowledge bases" style={{ padding: '32px 12px', fontSize: 13 }} />
            ) : (
              collections.map((kb) => (
                <div
                  key={kb.id}
                  onClick={() => selectKb(kb)}
                  style={{
                    padding: '10px 14px',
                    cursor: 'pointer',
                    borderBottom: '1px solid rgba(255,255,255,0.05)',
                    background: selectedKb?.id === kb.id ? 'rgba(184,115,51,0.16)' : 'transparent',
                  }}
                >
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 500,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {kb.name}
                  </div>
                  <div style={{ fontSize: 11, opacity: 0.55, marginTop: 2 }}>
                    {plural(kb.documentCount, 'file')}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: detail panel */}
        <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {!selectedKb ? (
            <Empty description="Select a knowledge base" style={{ margin: 'auto' }} />
          ) : (
            <>
              <div
                style={{
                  padding: '16px 20px 0',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>{selectedKb.name}</div>
                  {selectedKb.description && (
                    <div style={{ fontSize: 13, opacity: 0.55, marginTop: 4 }}>{selectedKb.description}</div>
                  )}
                </div>
                <Button size="small" danger type="primary" onClick={() => handleDeleteKb(selectedKb)}>
                  Delete
                </Button>
              </div>
              <Tabs
                activeKey={detailTab}
                onChange={setDetailTab}
                className="kb-tabs"
                style={{ flex: 1, minHeight: 0, padding: '0 0 0 20px' }}
                items={[
                  { key: 'files', label: 'Files', children: filesTab },
                  { key: 'chunks', label: 'Chunks', children: chunksTab },
                  { key: 'config', label: 'Config', children: configTab },
                  { key: 'retrieve', label: 'Retrieve', children: retrieveTab },
                ]}
              />
            </>
          )}
        </div>
      </div>

      <Modal
        open={showCreate}
        title="Create Knowledge Base"
        width={520}
        okText="Create"
        confirmLoading={creating}
        onOk={handleCreate}
        onCancel={() => setShowCreate(false)}
      >
        <Form layout="horizontal" labelCol={{ flex: '110px' }} style={{ marginTop: 16 }}>
          <Form.Item label="Name" required>
            <Input
              value={form.name}
              placeholder="My Knowledge Base"
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Form.Item>
          <Form.Item label="Description">
            <Input.TextArea
              value={form.description}
              rows={2}
              placeholder="Optional description..."
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Form.Item>
          <Form.Item label="Files">
            <div style={{ width: '100%' }}>
              <Button
                size="small"
                icon={<CloudUploadOutlined />}
                style={{ marginBottom: 8 }}
                onClick={() => fileInputRef.current?.click()}
              >
                Select Files
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={FILE_ACCEPT}
                style={{ display: 'none' }}
                onChange={(e) => {
                  const input = e.target;
                  if (!input.files) return;
                  const picked = Array.from(input.files);
                  setForm((f) => ({ ...f, files: [...f.files, ...picked] }));
                  input.value = '';
                }}
              />
              {form.files.length ? (
                <div style={{ border: BORDER, borderRadius: 4, maxHeight: 160, overflowY: 'auto' }}>
                  {form.files.map((f, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 12px',
                        borderBottom: '1px solid rgba(255,255,255,0.06)',
                      }}
                    >
                      <Space size={8}>
                        <Text style={{ fontSize: 13 }}>{f.name}</Text>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {formatSize(f.size)}
                        </Text>
                      </Space>
                      <Button
                        type="link"
                        size="small"
                        danger
                        onClick={() => setForm({ ...form, files: form.files.filter((_, j) => j !== i) })}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <Text type="secondary" style={{ fontSize: 13 }}>
                  No files selected
                </Text>
              )}
            </div>
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
