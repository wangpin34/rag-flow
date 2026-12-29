import { App, Button, Card, Descriptions, Drawer, Empty, Form, Input, InputNumber, Modal, Select, Space, Switch, Table, Tag } from 'antd';
import { ReloadOutlined, PlusOutlined } from '@ant-design/icons';
import ConnectionStatus, { ConnectionResult } from './ConnectionStatus';
import { useCallback, useEffect, useMemo, useState } from 'react';

interface Props {
  open: boolean;
  providerId: number | null;
  onClose: () => void;
  onRefresh: () => void;
}

const modelTypeOptions = [
  { label: 'Chat', value: 'chat' },
  { label: 'Embedding', value: 'embedding' },
  { label: 'Completion', value: 'completion' },
];

const emptyModelForm = {
  name: '',
  displayName: '',
  modelType: 'chat',
  contextWindow: null as number | null,
  embeddingDim: null as number | null,
  isActive: false,
};

export default function ProviderDetails({ open, providerId, onClose, onRefresh }: Props) {
  const { message } = App.useApp();
  const [provider, setProvider] = useState<any>(null);
  const [models, setModels] = useState<any[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [showAddModel, setShowAddModel] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [connection, setConnection] = useState<ConnectionResult>();
  const [checking, setChecking] = useState(false);
  const [modelForm, setModelForm] = useState(emptyModelForm);

  const isKnownProvider = useMemo(() => {
    const name = provider?.name?.toLowerCase();
    return name === 'ollama' || name === 'openai' || name === 'groq';
  }, [provider]);

  const loadData = useCallback(async () => {
    if (!providerId) return;
    try {
      setProvider(await window.api.provider.findById(providerId));
      setModels(await window.api.model.findByProviderId(providerId, true));
    } catch (error) {
      console.error('Error loading provider details:', error);
      message.error('Failed to load provider details');
    }
  }, [providerId, message]);

  useEffect(() => {
    if (open) {
      setConnection(undefined);
      loadData();
    }
  }, [open, loadData]);

  const fetchModelsFromProvider = async (key?: string) => {
    if (!providerId) return;
    setLoadingModels(true);
    try {
      const result = await window.api.provider.listModels(providerId, key);
      message.success(`Found ${result.total} models, added ${result.added} new models`);
      await loadData();
      onRefresh();
    } catch (error: any) {
      console.error('Error listing models:', error);
      message.error(`Failed to list models: ${error.message || error}`);
    } finally {
      setLoadingModels(false);
    }
  };

  const handleListModels = async () => {
    if (!provider) return;
    const name = provider.name.toLowerCase();
    if ((name === 'openai' || name === 'groq') && !provider.apiKey) {
      setShowApiKey(true);
      return;
    }
    await fetchModelsFromProvider();
  };

  const fetchModelsWithApiKey = async () => {
    if (!apiKey) {
      message.error('Please enter an API key');
      return;
    }
    setShowApiKey(false);
    await fetchModelsFromProvider(apiKey);
    setApiKey('');
  };

  const saveKey = async (value: string) => {
    if (!providerId) return;
    try {
      await window.api.provider.update(providerId, { apiKey: value.trim() || null });
      message.success(value.trim() ? 'API key saved' : 'API key cleared');
      setKeyInput('');
      await loadData();
      onRefresh();
    } catch (error: any) {
      message.error(`Failed to save API key: ${error.message || error}`);
    }
  };

  const handleCheckConnection = async () => {
    if (!providerId) return;
    setChecking(true);
    try {
      // An unsaved token typed in the field is tested without persisting it
      setConnection(await window.api.provider.checkConnection(providerId, keyInput.trim() || undefined));
    } catch (error: any) {
      setConnection({ ok: false, latencyMs: 0, error: error.message || String(error) });
    } finally {
      setChecking(false);
    }
  };

  const handleSaveKey = () => saveKey(keyInput);

  const handleAddModel = async () => {
    if (!providerId || !modelForm.name || !modelForm.modelType) {
      message.error('Please fill in required fields');
      return;
    }
    try {
      await window.api.model.create({
        provider: { connect: { id: providerId } },
        name: modelForm.name,
        displayName: modelForm.displayName || modelForm.name,
        modelType: modelForm.modelType,
        contextWindow: modelForm.contextWindow,
        embeddingDim: modelForm.embeddingDim,
        isActive: modelForm.isActive,
      });
      message.success('Model added successfully');
      setShowAddModel(false);
      setModelForm(emptyModelForm);
      await loadData();
      onRefresh();
    } catch (error: any) {
      console.error('Error adding model:', error);
      message.error(`Failed to add model: ${error.message || error}`);
    }
  };

  const toggleModelActive = async (modelId: number) => {
    try {
      await window.api.model.toggleActive(modelId);
      await loadData();
      onRefresh();
    } catch (error) {
      console.error('Error toggling model:', error);
      message.error('Failed to toggle model status');
    }
  };

  return (
    <>
      <Drawer open={open} onClose={onClose} width={600} title={`${provider?.name ?? ''} - Models`}>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Card size="small" title="Provider Information">
            <Descriptions column={1} size="small">
              <Descriptions.Item label="Name">{provider?.name}</Descriptions.Item>
              <Descriptions.Item label="API Endpoint">{provider?.apiEndpoint || 'N/A'}</Descriptions.Item>
              <Descriptions.Item label="Connection">
                <Space>
                  <ConnectionStatus result={connection} checking={checking} />
                  <Button size="small" loading={checking} onClick={handleCheckConnection}>
                    Test Connection
                  </Button>
                </Space>
                {connection && !connection.ok && connection.error && (
                  <div style={{ color: 'var(--ant-color-error, #ff4d4f)', fontSize: 12, marginTop: 4 }}>
                    {connection.error}
                  </div>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Enabled">
                <Tag color={provider?.isActive ? 'blue' : 'default'}>
                  {provider?.isActive ? 'Enabled' : 'Disabled'}
                </Tag>
              </Descriptions.Item>
            </Descriptions>
          </Card>

          <Card size="small" title="API Token (optional for local services such as Ollama)">
            <Space.Compact style={{ width: '100%' }}>
              <Input.Password
                value={keyInput}
                placeholder={provider?.apiKey ? 'Token configured — enter new value to replace' : 'Enter API token'}
                onChange={(e) => setKeyInput(e.target.value)}
                onPressEnter={handleSaveKey}
              />
              <Button type="primary" disabled={!keyInput.trim()} onClick={handleSaveKey}>
                Save
              </Button>
              <Button
                danger
                disabled={!provider?.apiKey}
                onClick={() => saveKey('')}
              >
                Clear
              </Button>
            </Space.Compact>
          </Card>

          <Space>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowAddModel(true)}>
              Add Model Manually
            </Button>
            {isKnownProvider && (
              <Button icon={<ReloadOutlined />} loading={loadingModels} onClick={handleListModels}>
                List Models from API
              </Button>
            )}
          </Space>

          <Card size="small" title="Models">
            <Table
              size="small"
              rowKey="id"
              pagination={false}
              scroll={{ y: 400 }}
              dataSource={models}
              locale={{ emptyText: <Empty description="No models yet" /> }}
              columns={[
                { title: 'Name', dataIndex: 'name', ellipsis: true },
                { title: 'Type', dataIndex: 'modelType', width: 100 },
                { title: 'Context', dataIndex: 'contextWindow', width: 100 },
                {
                  title: 'Active',
                  dataIndex: 'isActive',
                  width: 80,
                  render: (value: boolean, row: any) => (
                    <Switch checked={value} onChange={() => toggleModelActive(row.id)} />
                  ),
                },
              ]}
            />
          </Card>
        </Space>
      </Drawer>

      <Modal
        open={showAddModel}
        title="Add Model"
        width={600}
        okText="Add Model"
        onOk={handleAddModel}
        onCancel={() => setShowAddModel(false)}
      >
        <Form layout="horizontal" labelCol={{ flex: '140px' }} style={{ marginTop: 16 }}>
          <Form.Item label="Model Name" required>
            <Input
              value={modelForm.name}
              placeholder="e.g., gpt-4, llama3.2"
              onChange={(e) => setModelForm({ ...modelForm, name: e.target.value })}
            />
          </Form.Item>
          <Form.Item label="Display Name">
            <Input
              value={modelForm.displayName}
              placeholder="e.g., GPT-4, Llama 3.2"
              onChange={(e) => setModelForm({ ...modelForm, displayName: e.target.value })}
            />
          </Form.Item>
          <Form.Item label="Model Type" required>
            <Select
              value={modelForm.modelType}
              options={modelTypeOptions}
              placeholder="Select model type"
              onChange={(modelType) => setModelForm({ ...modelForm, modelType })}
            />
          </Form.Item>
          <Form.Item label="Context Window">
            <InputNumber
              value={modelForm.contextWindow}
              placeholder="e.g., 8192"
              min={0}
              style={{ width: '100%' }}
              onChange={(contextWindow) => setModelForm({ ...modelForm, contextWindow })}
            />
          </Form.Item>
          {modelForm.modelType === 'embedding' && (
            <Form.Item label="Embedding Dimensions">
              <InputNumber
                value={modelForm.embeddingDim}
                placeholder="e.g., 768, 1536"
                min={0}
                style={{ width: '100%' }}
                onChange={(embeddingDim) => setModelForm({ ...modelForm, embeddingDim })}
              />
            </Form.Item>
          )}
          <Form.Item label="Active">
            <Switch
              checked={modelForm.isActive}
              onChange={(isActive) => setModelForm({ ...modelForm, isActive })}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={showApiKey}
        title="Enter API Key"
        okText="Fetch Models"
        onOk={fetchModelsWithApiKey}
        onCancel={() => setShowApiKey(false)}
      >
        <Form layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item label="API Key" required>
            <Input.Password value={apiKey} placeholder="sk-..." onChange={(e) => setApiKey(e.target.value)} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
