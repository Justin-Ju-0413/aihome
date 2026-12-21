'use client';

import { useEffect, useState } from 'react';
import { Sparkles, TrendingUp, Zap } from 'lucide-react';
import type { AgentRecommendation } from '@/lib/recommendations/types';

export function RecommendationsPanel() {
  const [recommendations, setRecommendations] = useState<AgentRecommendation[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadRecommendations();
  }, []);

  async function loadRecommendations() {
    try {
      const res = await fetch('/api/recommendations');
      const data = await res.json();
      setRecommendations(data.recommendations || []);
    } catch (error) {
      console.error('Failed to load recommendations:', error);
    } finally {
      setIsLoading(false);
    }
  }

  if (isLoading) {
    return (
      <div className="border dark:border-gray-700 rounded-lg p-6">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <h3 className="font-semibold text-gray-900 dark:text-white">智能推荐</h3>
        </div>
        <div className="text-sm text-gray-600 dark:text-gray-400">加载中...</div>
      </div>
    );
  }

  if (recommendations.length === 0) {
    return (
      <div className="border dark:border-gray-700 rounded-lg p-6">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <h3 className="font-semibold text-gray-900 dark:text-white">智能推荐</h3>
        </div>
        <div className="text-sm text-gray-600 dark:text-gray-400">
          暂无推荐。使用更多 agent 后，系统将为您提供个性化推荐。
        </div>
      </div>
    );
  }

  return (
    <div className="border dark:border-gray-700 rounded-lg p-6">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400" />
        <h3 className="font-semibold text-gray-900 dark:text-white">智能推荐</h3>
        <span className="text-xs text-gray-500 dark:text-gray-500">
          基于使用模式和上下文
        </span>
      </div>

      {/* Recommendations List */}
      <div className="space-y-3">
        {recommendations.map((rec, index) => (
          <div
            key={rec.agentId}
            className="p-3 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 rounded-lg border border-blue-200 dark:border-blue-800 hover:shadow-md transition-shadow"
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  {index === 0 && (
                    <Zap className="w-4 h-4 text-yellow-600 dark:text-yellow-400" />
                  )}
                  <span className="font-medium text-gray-900 dark:text-white">
                    {rec.agentName}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                    {rec.agentType}
                  </span>
                </div>

                {/* Reasons */}
                <div className="flex flex-wrap gap-1 mb-2">
                  {rec.reasons.map((reason, i) => (
                    <span
                      key={i}
                      className="text-xs px-2 py-0.5 rounded-full bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400"
                    >
                      {reason}
                    </span>
                  ))}
                </div>

                {rec.description && (
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    {rec.description}
                  </p>
                )}
              </div>

              {/* Score Badge */}
              <div className="ml-3 flex flex-col items-center">
                <div className="relative w-12 h-12">
                  <svg className="w-12 h-12 transform -rotate-90">
                    <circle
                      cx="24"
                      cy="24"
                      r="20"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                      className="text-gray-200 dark:text-gray-700"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r="20"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                      strokeDasharray={`${rec.score * 125.6} 125.6`}
                      className="text-blue-600 dark:text-blue-400"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-xs font-bold text-gray-900 dark:text-white">
                      {Math.round(rec.score * 100)}
                    </span>
                  </div>
                </div>
                <TrendingUp className="w-3 h-3 text-blue-600 dark:text-blue-400 mt-1" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Refresh hint */}
      <div className="mt-4 text-xs text-center text-gray-500 dark:text-gray-500">
        推荐会根据您的使用情况自动更新
      </div>
    </div>
  );
}
