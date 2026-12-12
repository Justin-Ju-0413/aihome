export type UsageSource =
  | 'cc-switch' | 'claude' | 'codex' | 'opencode' | 'hermes' | 'openclaw' | 'zcode' | 'dsh';
export type ActiveUsageSource = UsageSource;

export const ACTIVE_SOURCES: ActiveUsageSource[] = [
  'cc-switch', 'claude', 'codex', 'opencode', 'hermes', 'openclaw', 'zcode', 'dsh',
];

export interface UsageEvent {
  source: ActiveUsageSource;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
  latencyMs?: number;
  sessionId?: string;
  project?: string;
  costKind?: 'recorded' | 'estimated' | 'unknown';
  timestamp: number;
}

export type ScannedEvent = UsageEvent & { rawId: string };

export interface Checkpoint {
  ts: number;
  mtime: number;
  boundary?: Record<string, number>;
}

export const EMPTY_CHECKPOINT: Checkpoint = { ts: 0, mtime: 0 };

export type SourceStatus = 'ready' | 'unavailable' | 'error' | 'not-supported';

export interface SourceInfo {
  id: UsageSource;
  label: string;
  path?: string;
  status: SourceStatus;
  message?: string;
  lastScanAt?: number;
  eventCount?: number;
}
