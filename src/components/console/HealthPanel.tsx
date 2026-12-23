'use client';

import { useEffect, useState } from 'react';
import { Activity, AlertCircle, CheckCircle, Clock, TrendingUp } from 'lucide-react';
import type { SystemHealth } from '@/lib/monitoring/types';

export function HealthPanel() {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const loadHealth = () => {
      fetch('/api/monitoring?action=health')
        .then((res) => res.json())
        .then((data) => {
          if (!cancelled) setHealth(data);
        })
        .catch((error) => {
          console.error('Failed to load health:', error);
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    };
    loadHealth();
    const interval = setInterval(loadHealth, 30000); // Refresh every 30s
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  if (isLoading || !health) {
    return (
      <div className="panel p-6">
        <div className="flex items-center gap-2 mb-4">
          <Activity className="h-4 w-4 text-primary" />
          <h3 className="font-heading font-semibold text-heading">系统健康</h3>
        </div>
        <div className="text-sm text-muted">加载中...</div>
      </div>
    );
  }

  const statusColor = {
    healthy: 'text-primary',
    degraded: 'text-amber-600 dark:text-amber-400',
    down: 'text-accent',
  }[health.status];

  const StatusIcon = {
    healthy: CheckCircle,
    degraded: AlertCircle,
    down: AlertCircle,
  }[health.status];

  return (
    <div className="panel p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-primary" />
          <h3 className="font-heading font-semibold text-heading">系统健康</h3>
        </div>
        <div className={`flex items-center gap-2 ${statusColor}`}>
          <StatusIcon className="h-4 w-4" />
          <span className="text-sm font-medium capitalize">{health.status}</span>
        </div>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-4">
        {/* Active agents */}
        <div className="panel-inset p-4">
          <div className="flex items-center gap-2 text-sm text-muted mb-1">
            <TrendingUp className="h-4 w-4" />
            活跃 Agent
          </div>
          <div className="data text-2xl font-semibold text-heading">
            {health.activeAgents}
          </div>
          <div className="data text-xs text-muted mt-1">
            总计 {health.totalAgents}
          </div>
        </div>

        {/* Error rate */}
        <div className="panel-inset p-4">
          <div className="flex items-center gap-2 text-sm text-muted mb-1">
            <AlertCircle className="h-4 w-4" />
            错误率
          </div>
          <div className="data text-2xl font-semibold text-heading">
            {(health.errorRate * 100).toFixed(1)}%
          </div>
          <div className="data text-xs text-muted mt-1">
            过去1小时
          </div>
        </div>

        {/* Avg response time */}
        <div className="panel-inset p-4">
          <div className="flex items-center gap-2 text-sm text-muted mb-1">
            <Clock className="h-4 w-4" />
            平均响应
          </div>
          <div className="data text-2xl font-semibold text-heading">
            {health.avgResponseTime > 0 ? (health.avgResponseTime / 1000).toFixed(2) : '0.00'}s
          </div>
          <div className="data text-xs text-muted mt-1">
            响应时间
          </div>
        </div>

        {/* Last check */}
        <div className="panel-inset p-4">
          <div className="flex items-center gap-2 text-sm text-muted mb-1">
            <CheckCircle className="h-4 w-4" />
            最后检查
          </div>
          <div className="data text-sm font-medium text-heading">
            {new Date(health.lastCheck).toLocaleTimeString()}
          </div>
          <div className="data text-xs text-muted mt-1">
            自动刷新
          </div>
        </div>
      </div>
    </div>
  );
}
