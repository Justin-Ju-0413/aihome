'use client';

import { useEffect, useState } from 'react';
import { BarChart3, TrendingUp, Users } from 'lucide-react';
import type { AgentMetrics } from '@/lib/monitoring/types';

export function AnalyticsPanel() {
  const [metrics, setMetrics] = useState<AgentMetrics[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadMetrics();
  }, []);

  async function loadMetrics() {
    try {
      const res = await fetch('/api/monitoring?action=metrics');
      const data = await res.json();
      setMetrics(data.metrics || []);
    } catch (error) {
      console.error('Failed to load metrics:', error);
    } finally {
      setIsLoading(false);
    }
  }

  if (isLoading) {
    return (
      <div className="border dark:border-gray-700 rounded-lg p-6">
        <div className="flex items-center gap-2 mb-4">
          <BarChart3 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          <h3 className="font-semibold text-gray-900 dark:text-white">使用分析</h3>
        </div>
        <div className="text-sm text-gray-600 dark:text-gray-400">加载中...</div>
      </div>
    );
  }

  const topAgents = metrics.slice(0, 5);
  const totalInvocations = metrics.reduce((sum, m) => sum + m.invocations, 0);

  return (
    <div className="border dark:border-gray-700 rounded-lg p-6">
      {/* Header */}
      <div className="flex items-center gap-2 mb-6">
        <BarChart3 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
        <h3 className="font-semibold text-gray-900 dark:text-white">使用分析</h3>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="text-center">
          <div className="text-2xl font-bold text-gray-900 dark:text-white">
            {metrics.length}
          </div>
          <div className="text-xs text-gray-600 dark:text-gray-400">总 Agent 数</div>
        </div>
        <div className="text-center">
          <div className="text-2xl font-bold text-gray-900 dark:text-white">
            {totalInvocations}
          </div>
          <div className="text-xs text-gray-600 dark:text-gray-400">总调用次数</div>
        </div>
        <div className="text-center">
          <div className="text-2xl font-bold text-gray-900 dark:text-white">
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
          <div className="text-xs text-gray-600 dark:text-gray-400">平均成功率</div>
        </div>
      </div>

      {/* Top Agents */}
      {topAgents.length > 0 && (
        <>
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-gray-600 dark:text-gray-400" />
            <h4 className="text-sm font-medium text-gray-900 dark:text-white">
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
                  className="p-3 bg-gray-50 dark:bg-gray-800 rounded"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-gray-500 dark:text-gray-500">
                        #{index + 1}
                      </span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {metric.agentName}
                      </span>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                      {metric.invocations} 次
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-gray-600 dark:text-gray-400">成功率</span>
                      <div className="font-medium text-gray-900 dark:text-white">
                        {successRate.toFixed(0)}%
                      </div>
                    </div>
                    <div>
                      <span className="text-gray-600 dark:text-gray-400">平均时长</span>
                      <div className="font-medium text-gray-900 dark:text-white">
                        {(metric.avgDuration / 1000).toFixed(1)}s
                      </div>
                    </div>
                    <div>
                      <span className="text-gray-600 dark:text-gray-400">最后调用</span>
                      <div className="font-medium text-gray-900 dark:text-white">
                        {metric.lastInvoked
                          ? new Date(metric.lastInvoked).toLocaleDateString()
                          : '-'}
                      </div>
                    </div>
                  </div>

                  {/* Success bar */}
                  <div className="mt-2 h-1 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-green-600 dark:bg-green-400"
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
        <div className="text-center text-sm text-gray-600 dark:text-gray-400 py-8">
          暂无使用数据
        </div>
      )}
    </div>
  );
}
