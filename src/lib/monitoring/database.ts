import { join } from 'path';
import { homedir } from 'os';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'fs';
import type { AgentInvocation, AgentMetrics } from './types';

// Monitoring data storage using JSON files.
// AIHOME_MONITORING_DIR redirects tests/e2e to a temp directory (production default: ~/.aihome).
function monitoringDir(): string {
  return process.env.AIHOME_MONITORING_DIR ?? join(homedir(), '.aihome');
}

function invocationsFile(): string {
  return join(monitoringDir(), 'invocations.json');
}

function metricsFile(): string {
  return join(monitoringDir(), 'metrics.json');
}

function ensureDir(): void {
  const dir = monitoringDir();
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

interface StorageData {
  invocations: AgentInvocation[];
  metrics: Record<string, AgentMetrics>;
}

let cache: StorageData | null = null;

export function getMonitoringData(): StorageData {
  if (cache) return cache;

  try {
    const invocationsPath = invocationsFile();
    const metricsPath = metricsFile();
    const invocations = existsSync(invocationsPath)
      ? JSON.parse(readFileSync(invocationsPath, 'utf-8'))
      : [];

    const metrics = existsSync(metricsPath)
      ? JSON.parse(readFileSync(metricsPath, 'utf-8'))
      : {};

    cache = { invocations, metrics };
    return cache;
  } catch (error) {
    console.error('Failed to load monitoring data:', error);
    cache = { invocations: [], metrics: {} };
    return cache;
  }
}

export function saveInvocation(invocation: AgentInvocation) {
  const data = getMonitoringData();
  data.invocations.push(invocation);

  // Keep only last 1000 invocations
  if (data.invocations.length > 1000) {
    data.invocations = data.invocations.slice(-1000);
  }

  ensureDir();
  writeFileSync(invocationsFile(), JSON.stringify(data.invocations, null, 2));
  cache = data;
}

export function updateInvocation(id: string, updates: Partial<AgentInvocation>) {
  const data = getMonitoringData();
  const invocation = data.invocations.find(i => i.id === id);

  if (invocation) {
    Object.assign(invocation, updates);
    ensureDir();
    writeFileSync(invocationsFile(), JSON.stringify(data.invocations, null, 2));
    cache = data;
  }
}

export function saveMetrics(agentId: string, metrics: AgentMetrics) {
  const data = getMonitoringData();
  data.metrics[agentId] = metrics;

  ensureDir();
  writeFileSync(metricsFile(), JSON.stringify(data.metrics, null, 2));
  cache = data;
}

export function getInvocations(limit?: number): AgentInvocation[] {
  const data = getMonitoringData();
  const sorted = [...data.invocations].sort((a, b) =>
    new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
  );

  return limit ? sorted.slice(0, limit) : sorted;
}

export function getMetrics(agentId?: string): AgentMetrics[] {
  const data = getMonitoringData();

  if (agentId) {
    const metric = data.metrics[agentId];
    return metric ? [metric] : [];
  }

  return Object.values(data.metrics).sort((a, b) => b.invocations - a.invocations);
}

export function clearOldData(daysOld: number = 30) {
  const cutoff = Date.now() - daysOld * 24 * 60 * 60 * 1000;
  const data = getMonitoringData();

  data.invocations = data.invocations.filter(
    i => new Date(i.startTime).getTime() > cutoff
  );

  ensureDir();
  writeFileSync(invocationsFile(), JSON.stringify(data.invocations, null, 2));
  cache = data;
}
