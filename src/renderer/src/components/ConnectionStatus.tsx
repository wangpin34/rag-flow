import { Tag, Tooltip } from 'antd';

export interface ConnectionResult {
  ok: boolean;
  status?: number;
  latencyMs: number;
  error?: string;
}

interface Props {
  result?: ConnectionResult;
  checking?: boolean;
}

export default function ConnectionStatus({ result, checking }: Props) {
  if (checking) return <Tag color="processing">Checking…</Tag>;
  if (!result) return <Tag>Not checked</Tag>;
  if (result.ok) {
    return <Tag color="success">Connected · {result.latencyMs} ms</Tag>;
  }
  return (
    <Tooltip title={result.error}>
      <Tag color="error">Failed</Tag>
    </Tooltip>
  );
}
