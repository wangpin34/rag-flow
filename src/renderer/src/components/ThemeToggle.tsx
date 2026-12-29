import { MoonOutlined, SunOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { noDragRegion } from '../titlebar';

interface Props {
  colorMode: 'dark' | 'light';
  onChange: (mode: 'dark' | 'light') => void;
}

export default function ThemeToggle({ colorMode, onChange }: Props) {
  const next = colorMode === 'dark' ? 'light' : 'dark';
  return (
    <Button
      style={noDragRegion}
      shape="circle"
      size="small"
      type="text"
      icon={colorMode === 'dark' ? <MoonOutlined /> : <SunOutlined />}
      title={`Switch to ${next} mode`}
      aria-label={`Switch to ${next} mode`}
      onClick={() => onChange(next)}
    />
  );
}
