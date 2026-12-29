import { App, Button, Form, Input, Modal, Select, Space, Switch, Table } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import ProviderDetails from '../components/ProviderDetails';
import ConnectionStatus, { ConnectionResult } from '../components/ConnectionStatus';

export default function ProvidersPanel() {
  const { message } = App.useApp();
  const [providers, setProviders] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newProvider, setNewProvider] = useState({ name: '', apiEndpoint: '', apiKey: '' });
  const [detailsId, setDetailsId] = useState<number | null>(null);
  const [connections, setConnections] = useState<Record<number, ConnectionResult>>({});
  const [checking, setChecking] = useState<Record<number, boolean>>({});

  const checkConnection = async (id: number) => {
    setChecking((c) => ({ ...c, [id]: true }));
    try {
      const result = await window.api.provider.checkConnection(id);
      setConnections((c) => ({ ...c, [id]: result }));
    } catch (error: any) {
      setConnections((c) => ({ ...c, [id]: { ok: false, latencyMs: 0, error: error.message || String(error) } }));
    } finally {
      setChecking((c) => ({ ...c, [id]: false }));
    }
  };

  const load = useCallback(async () => {
    try {
      setProviders(await window.api.provider.findAll(true));
    } catch (error) {
      console.error('Error loading data:', error);
      message.error('Failed to load data');
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleActive = async (id: number) => {
    try {
      await window.api.provider.toggleActive(id);
      await load();
    } catch (error) {
      message.error('Failed to toggle provider status');
      console.error(error);
    }
  };

  const handleAdd = async () => {
    try {
      await window.api.provider.create({
        name: newProvider.name,
        apiEndpoint: newProvider.apiEndpoint || null,
        apiKey: newProvider.apiKey || null,
      });
      message.success('Provider added successfully');
      setShowAdd(false);
      setNewProvider({ name: '', apiEndpoint: '', apiKey: '' });
      await load();
    } catch (error) {
      message.error('Failed to add provider');
      console.error(error);
    }
  };

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowAdd(true)}>
        Add Provider
      </Button>
      <Table
        rowKey="id"
        pagination={false}
        dataSource={providers}
        columns={[
          { title: 'Name', dataIndex: 'name' },
          { title: 'API Endpoint', dataIndex: 'apiEndpoint', ellipsis: true },
          { title: 'API Key', dataIndex: 'apiKey', render: (v: string) => (v ? '••••••••' : '—') },
          {
            title: 'Connection',
            width: 190,
            render: (_: unknown, row: any) => (
              <Space size={4}>
                <ConnectionStatus result={connections[row.id]} checking={checking[row.id]} />
                <Button size="small" type="link" loading={checking[row.id]} onClick={() => checkConnection(row.id)}>
                  Test
                </Button>
              </Space>
            ),
          },
          {
            title: 'Enabled',
            dataIndex: 'isActive',
            width: 90,
            render: (v: boolean, row: any) => <Switch checked={v} onChange={() => toggleActive(row.id)} />,
          },
          {
            title: 'Actions',
            width: 140,
            render: (_: unknown, row: any) => (
              <Button size="small" onClick={() => setDetailsId(row.id)}>
                Manage Models
              </Button>
            ),
          },
        ]}
      />

      <Modal
        open={showAdd}
        title="Add Provider"
        okText="Add"
        onOk={handleAdd}
        onCancel={() => setShowAdd(false)}
      >
        <Form layout="horizontal" labelCol={{ flex: '120px' }} style={{ marginTop: 16 }}>
          <Form.Item label="Name" required>
            <Input
              value={newProvider.name}
              placeholder="OpenAI, Anthropic, etc."
              onChange={(e) => setNewProvider({ ...newProvider, name: e.target.value })}
            />
          </Form.Item>
          <Form.Item label="API Endpoint">
            <Input
              value={newProvider.apiEndpoint}
              placeholder="https://api.openai.com/v1"
              onChange={(e) => setNewProvider({ ...newProvider, apiEndpoint: e.target.value })}
            />
          </Form.Item>
          <Form.Item label="API Key">
            <Input.Password
              value={newProvider.apiKey}
              placeholder="sk-..."
              onChange={(e) => setNewProvider({ ...newProvider, apiKey: e.target.value })}
            />
          </Form.Item>
        </Form>
      </Modal>

      <ProviderDetails
        open={detailsId !== null}
        providerId={detailsId}
        onClose={() => setDetailsId(null)}
        onRefresh={load}
      />
    </Space>
  );
}

export function ModelsPanel() {
  const { message } = App.useApp();
  const [providers, setProviders] = useState<any[]>([]);
  const [models, setModels] = useState<any[]>([]);
  const [providerFilter, setProviderFilter] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setProviders(await window.api.provider.findAll(true));
      setModels(await window.api.model.findAll({ includeInactive: true }));
    } catch (error) {
      console.error('Error loading data:', error);
      message.error('Failed to load data');
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  const providerOptions = useMemo(
    () => providers.map((p) => ({ label: p.name, value: p.id })),
    [providers],
  );
  const filtered = useMemo(
    () => (providerFilter ? models.filter((m) => m.providerId === providerFilter) : models),
    [models, providerFilter],
  );

  const toggleActive = async (id: number) => {
    try {
      await window.api.model.toggleActive(id);
      await load();
    } catch (error) {
      message.error('Failed to toggle model status');
      console.error(error);
    }
  };

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Select
        value={providerFilter ?? undefined}
        options={providerOptions}
        placeholder="Filter by provider"
        allowClear
        style={{ width: '100%' }}
        onChange={(v) => setProviderFilter(v ?? null)}
      />
      <Table
        rowKey="id"
        pagination={false}
        dataSource={filtered}
        columns={[
          { title: 'Name', dataIndex: 'name' },
          { title: 'Display Name', dataIndex: 'displayName' },
          { title: 'Type', dataIndex: 'modelType' },
          { title: 'Context Window', dataIndex: 'contextWindow' },
          {
            title: 'Active',
            dataIndex: 'isActive',
            render: (v: boolean, row: any) => <Switch checked={v} onChange={() => toggleActive(row.id)} />,
          },
        ]}
      />
    </Space>
  );
}
