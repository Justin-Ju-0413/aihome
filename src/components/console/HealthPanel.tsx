'use client';

import { useEffect, useState } from 'react';
import { Activity, AlertCircle, CheckCircle, Clock, TrendingUp } from 'lucide-react';
import type { SystemHealth } from '@/lib/monitoring/types';

export function HealthPanel() {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadHealth();
    const interval = setInterval(loadHealth, 30000); // Refresh every 30s
    return () => clearInterval(interval);
  }, []);

  async function loadHealth() {
    try {
      const res = await fetch('/api/monitoring?action=health');
      const data = await res.json();
      setHealth(data);
    } catch (error) {
      console.error('Failed to load health:', error);
    } finally {
      setIsLoading(false);
    }
  }

  if (isLoading || !health) {
    return (
      <div className="border dark:border-gray-700 rounded-lg p-6">
        <div className="flex items-center gap-2 mb-4">
          <Activity className="w-5 h-5 text-gray-600 dark:text-gray-400" />
          <h3 className="font-semibold text-gray-900 dark:text-white">系统健康</h3>
        </div>
        <div className="text-sm text-gray-600 dark:text-gray-400">加载中...</div>
      </div>
    );
  }

  const statusColor = {
    healthy: 'text-green-600 dark:text-green-400',
    degraded: 'text-yellow-600 dark:text-yellow-400',
    down: 'text-red-600 dark:text-red-400',
  }[health.status];

  const StatusIcon = {
    healthy: CheckCircle,
    degraded: AlertCircle,
    down: AlertCircle,
  }[health.status];

  return (
    <div className="border dark:border-gray-700 rounded-lg p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-gray-600 dark:text-gray-400" />
          <h3 className="font-semibold text-gray-900 dark:text-white">系统健康</h3>
        </div>
        <div className={`flex items-center gap-2 ${statusColor}`}>
          <StatusIcon className="w-5 h-5" />
          <span className="font-medium capitalize">{health.status}</span>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 gap-4">
        {/* Active Agents */}
        <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded">
          <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 mb-1">
            <TrendingUp className="w-4 h-4" />
            活跃 Agent
          </div>
          <div className="text-2xl font-bold text-gray-900 dark:text-white">
            {health.activeAgents}
          </div>
          <div className="text-xs text-gray-500 dark:text-gray-500 mt-1">
            总计 {health.totalAgents}
          </div>
        </div>

        {/* Error Rate */}
        <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded">
          <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 mb-1">
            <AlertCircle className="w-4 h-4" />
            错误率
          </div>
          <div className="text-2xl font-bold text-gray-900 dark:text-white">
            {(health.errorRate * 100).toFixed(1)}%
          </div>
          <div className="text-xs text-gray-500 dark:text-gray-500 mt-1">
            过去1小时
          </div>
        </div>

        {/* Avg Response Time */}
        <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded">
          <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 mb-1">
            <Clock className="w-4 h-4" />
            平均响应
          </div>
          <div className="text-2xl font-bold text-gray-900 dark:text-white">
            {health.avgResponseTime > 0 ? (health.avgResponseTime / 1000).toFixed(2) : '0.00'}s
          </div>
          <div className="text-xs text-gray-500 dark:text-gray-500 mt-1">
            响应时间
          </div>
        </div>

        {/* Last Check */}
        <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded">
          <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 mb-1">
            <CheckCircle className="w-4 h-4" />
            最后检查
          </div>
          <div className="text-sm font-medium text-gray-900 dark:text-white">
            {new Date(health.lastCheck).toLocaleTimeString()}
          </div>
          <div className="text-xs text-gray-500 dark:text-gray-500 mt-1">
            自动刷新
          </div>
        </div>
      </div>
    </div>
  );
}
