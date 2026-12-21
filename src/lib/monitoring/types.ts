// Monitoring system types

export interface AgentMetrics {
  agentId: string;
  agentName: string;
  invocations: number;
  successCount: number;
  errorCount: number;
  avgDuration: number;
  lastInvoked?: string;
  lastError?: string;
}

export interface SystemHealth {
  status: 'healthy' | 'degraded' | 'down';
  activeAgents: number;
  totalAgents: number;
  errorRate: number;
  avgResponseTime: number;
  uptime: number;
  lastCheck: string;
}

export interface AgentInvocation {
  id: string;
  agentId: string;
  agentName: string;
  startTime: string;
  endTime?: string;
  duration?: number;
  status: 'running' | 'success' | 'error';
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface UsageStats {
  period: 'hour' | 'day' | 'week' | 'month';
  timestamp: string;
  invocations: number;
  uniqueAgents: number;
  avgDuration: number;
  errorRate: number;
}

export interface HealthCheckResult {
  component: string;
  status: 'ok' | 'warning' | 'error';
  message?: string;
  lastCheck: string;
  responseTime?: number;
}
