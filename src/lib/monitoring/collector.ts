import { getInvocations, getMetrics, saveInvocation, updateInvocation, saveMetrics } from './database';
import type { AgentInvocation, AgentMetrics, SystemHealth, UsageStats } from './types';

/**
 * Monitoring collector - tracks agent invocations and metrics
 */
export class MonitoringCollector {
  /**
   * Record agent invocation start
   */
  static startInvocation(invocation: Omit<AgentInvocation, 'id' | 'status' | 'startTime'>): string {
    const id = `inv_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const startTime = new Date().toISOString();

    const newInvocation: AgentInvocation = {
      id,
      agentId: invocation.agentId,
      agentName: invocation.agentName,
      startTime,
      status: 'running',
      metadata: invocation.metadata,
    };

    saveInvocation(newInvocation);
    return id;
  }

  /**
   * Record invocation completion
   */
  static endInvocation(id: string, success: boolean, error?: string) {
    const endTime = new Date().toISOString();
    const invocations = getInvocations();
    const invocation = invocations.find(i => i.id === id);

    if (!invocation) return;

    const duration = new Date(endTime).getTime() - new Date(invocation.startTime).getTime();
    const status = success ? 'success' : 'error';

    updateInvocation(id, {
      endTime,
      duration,
      status,
      error: error || undefined,
    });

    // Update agent metrics
    this.updateAgentMetrics(invocation.agentId, invocation.agentName, status, duration, error);
  }

  /**
   * Update aggregated agent metrics
   */
  private static updateAgentMetrics(
    agentId: string,
    agentName: string,
    status: string,
    duration: number,
    error?: string
  ) {
    const metrics = getMetrics(agentId);
    const existing = metrics[0];

    if (existing) {
      // Update existing metrics
      const newInvocations = existing.invocations + 1;
      const newSuccessCount = existing.successCount + (status === 'success' ? 1 : 0);
      const newErrorCount = existing.errorCount + (status === 'error' ? 1 : 0);
      const totalDuration = existing.avgDuration * existing.invocations + duration;

      saveMetrics(agentId, {
        ...existing,
        invocations: newInvocations,
        successCount: newSuccessCount,
        errorCount: newErrorCount,
        avgDuration: totalDuration / newInvocations,
        lastInvoked: new Date().toISOString(),
        lastError: error || existing.lastError,
      });
    } else {
      // Create new metrics
      saveMetrics(agentId, {
        agentId,
        agentName,
        invocations: 1,
        successCount: status === 'success' ? 1 : 0,
        errorCount: status === 'error' ? 1 : 0,
        avgDuration: duration,
        lastInvoked: new Date().toISOString(),
        lastError: error,
      });
    }
  }

  /**
   * Get agent metrics
   */
  static getAgentMetrics(agentId?: string): AgentMetrics[] {
    return getMetrics(agentId);
  }

  /**
   * Get system health
   */
  static getSystemHealth(): SystemHealth {
    const invocations = getInvocations();
    const oneHourAgo = Date.now() - 60 * 60 * 1000;

    // Filter recent invocations (last hour)
    const recentInvocations = invocations.filter(
      i => new Date(i.startTime).getTime() > oneHourAgo
    );

    // Count unique agents
    const uniqueAgents = new Set(recentInvocations.map(i => i.agentId));
    const activeAgents = recentInvocations.filter(i => i.status === 'running').length;

    // Calculate error rate
    const totalRecent = recentInvocations.length;
    const errors = recentInvocations.filter(i => i.status === 'error').length;
    const errorRate = totalRecent > 0 ? errors / totalRecent : 0;

    // Calculate average response time
    const completedInvocations = recentInvocations.filter(i => i.duration !== undefined);
    const avgResponseTime = completedInvocations.length > 0
      ? completedInvocations.reduce((sum, i) => sum + (i.duration || 0), 0) / completedInvocations.length
      : 0;

    // Determine status
    let status: 'healthy' | 'degraded' | 'down' = 'healthy';
    if (errorRate > 0.5) status = 'down';
    else if (errorRate > 0.2 || avgResponseTime > 10000) status = 'degraded';

    return {
      status,
      activeAgents,
      totalAgents: uniqueAgents.size,
      errorRate,
      avgResponseTime,
      uptime: Date.now(), // Simplified
      lastCheck: new Date().toISOString(),
    };
  }

  /**
   * Aggregate usage stats for a time period
   */
  static aggregateUsageStats(period: 'hour' | 'day' | 'week'): UsageStats[] {
    const invocations = getInvocations();
    const now = Date.now();

    let cutoffTime: number;
    let bucketSize: number;

    switch (period) {
      case 'hour':
        cutoffTime = now - 60 * 60 * 1000;
        bucketSize = 10 * 60 * 1000; // 10-minute buckets
        break;
      case 'day':
        cutoffTime = now - 24 * 60 * 60 * 1000;
        bucketSize = 60 * 60 * 1000; // 1-hour buckets
        break;
      case 'week':
        cutoffTime = now - 7 * 24 * 60 * 60 * 1000;
        bucketSize = 24 * 60 * 60 * 1000; // 1-day buckets
        break;
    }

    // Filter and group by time buckets
    const filtered = invocations.filter(
      i => new Date(i.startTime).getTime() > cutoffTime
    );

    const buckets = new Map<number, AgentInvocation[]>();

    for (const inv of filtered) {
      const bucket = Math.floor(new Date(inv.startTime).getTime() / bucketSize) * bucketSize;
      if (!buckets.has(bucket)) {
        buckets.set(bucket, []);
      }
      buckets.get(bucket)!.push(inv);
    }

    // Convert to stats
    const stats: UsageStats[] = [];

    for (const [timestamp, invs] of buckets) {
      const uniqueAgents = new Set(invs.map(i => i.agentId)).size;
      const completed = invs.filter(i => i.duration !== undefined);
      const avgDuration = completed.length > 0
        ? completed.reduce((sum, i) => sum + (i.duration || 0), 0) / completed.length
        : 0;
      const errorCount = invs.filter(i => i.status === 'error').length;
      const errorRate = invs.length > 0 ? errorCount / invs.length : 0;

      stats.push({
        period,
        timestamp: new Date(timestamp).toISOString(),
        invocations: invs.length,
        uniqueAgents,
        avgDuration,
        errorRate,
      });
    }

    return stats.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }
}
