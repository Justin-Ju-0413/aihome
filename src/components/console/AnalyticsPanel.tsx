'use client';

import { useEffect, useState } from 'react';
import { BarChart3, TrendingUp } from 'lucide-react';
import type { AgentMetrics } from '@/lib/monitoring/types';

export function AnalyticsPanel() {
  const [metrics, setMetrics] = useState<AgentMetrics[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/monitoring?action=metrics')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setMetrics(data.metrics || []);
      })
      .catch((error) => {
        console.error('Failed to load metrics:', error);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (isLoading) {
    return (
      <div className="panel p-6">
        <div className="flex items-center gap-2 mb-4">
          <BarChart3 className="h-4 w-4 text-primary" />
          <h3 className="font-heading font-semibold text-heading">使用分析</h3>
        </div>
        <div className="text-sm text-muted">加载中...</div>
      </div>
    );
  }

  const topAgents = metrics.slice(0, 5);
  const totalInvocations = metrics.reduce((sum, m) => sum + m.invocations, 0);

  return (
    <div className="panel p-6">
      {/* Header */}
      <div className="flex items-center gap-2 mb-6">
        <BarChart3 className="h-4 w-4 text-primary" />
        <h3 className="font-heading font-semibold text-heading">使用分析</h3>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="panel-inset p-3 text-center">
          <div className="data text-2xl font-semibold text-heading">
            {metrics.length}
          </div>
          <div className="text-xs text-muted mt-0.5">总 Agent 数</div>
        </div>
        <div className="panel-inset p-3 text-center">
          <div className="data text-2xl font-semibold text-heading">
            {totalInvocations}
          </div>
          <div className="text-xs text-muted mt-0.5">总调用次数</div>
        </div>
        <div className="panel-inset p-3 text-center">
          <div className="data text-2xl font-semibold text-heading">
            {metrics.length > 0
              ? (
                  metrics.reduce((sum, m) =>
                    m.invocations > 0
                      ? sum + (m.successCount / m.invocations) * 100
                      : sum
                  , 0) / metrics.length
                ).toFixed(0)
              : 0}
            %
          </div>
          <div className="text-xs text-muted mt-0.5">平均成功率</div>
        </div>
      </div>

      {/* Top agents */}
      {topAgents.length > 0 && (
        <>
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="h-4 w-4 text-muted" />
            <h4 className="font-heading text-sm font-medium text-heading">
              最常用 Agent
            </h4>
          </div>

          <div className="space-y-3">
            {topAgents.map((metric, index) => {
              const successRate =
                metric.invocations > 0
                  ? (metric.successCount / metric.invocations) * 100
                  : 0;

              return (
                <div
                  key={metric.agentId}
                  className="panel-inset p-3"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="data text-xs font-bold text-muted">
                        #{index + 1}
                      </span>
                      <span className="text-sm font-medium text-heading">
                        {metric.agentName}
                      </span>
                    </div>
                    <span className="data text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                      {metric.invocations} 次
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-muted">成功率</span>
                      <div className="data font-medium text-heading">
                        {successRate.toFixed(0)}%
                      </div>
                    </div>
                    <div>
                      <span className="text-muted">平均时长</span>
                      <div className="data font-medium text-heading">
                        {(metric.avgDuration / 1000).toFixed(1)}s
                      </div>
                    </div>
                    <div>
                      <span className="text-muted">最后调用</span>
                      <div className="data font-medium text-heading">
                        {metric.lastInvoked
                          ? new Date(metric.lastInvoked).toLocaleDateString()
                          : '-'}
                      </div>
                    </div>
                  </div>

                  {/* Success bar */}
                  <div className="mt-2 h-1 bg-divider rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${successRate}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {topAgents.length === 0 && (
        <div className="text-center text-sm text-muted py-8">
          暂无使用数据
        </div>
      )}
    </div>
  );
}
