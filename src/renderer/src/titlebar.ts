import type { CSSProperties } from 'react';

export const isMac = navigator.userAgent.includes('Mac');

// Room for the macOS traffic-light buttons when the title bar is hidden
export const TRAFFIC_LIGHT_PAD = isMac ? 84 : 0;

export const TITLEBAR_HEIGHT = 40;

export const dragRegion = { WebkitAppRegion: 'drag' } as CSSProperties;
export const noDragRegion = { WebkitAppRegion: 'no-drag' } as CSSProperties;
