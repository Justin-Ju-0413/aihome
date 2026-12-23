'use client';

import { useEffect, useState } from 'react';
import { Sparkles, TrendingUp, Zap } from 'lucide-react';
import type { AgentRecommendation } from '@/lib/recommendations/types';

export function RecommendationsPanel() {
  const [recommendations, setRecommendations] = useState<AgentRecommendation[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/recommendations')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setRecommendations(data.recommendations || []);
      })
      .catch((error) => {
        console.error('Failed to load recommendations:', error);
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
          <Sparkles className="h-4 w-4 text-primary" />
          <h3 className="font-heading font-semibold text-heading">智能推荐</h3>
        </div>
        <div className="text-sm text-muted">加载中...</div>
      </div>
    );
  }

  if (recommendations.length === 0) {
    return (
      <div className="panel p-6">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="h-4 w-4 text-primary" />
          <h3 className="font-heading font-semibold text-heading">智能推荐</h3>
        </div>
        <div className="text-sm text-muted">
          暂无推荐。使用更多 agent 后，系统将为您提供个性化推荐。
        </div>
      </div>
    );
  }

  return (
    <div className="panel p-6">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <Sparkles className="h-4 w-4 text-primary" />
        <h3 className="font-heading font-semibold text-heading">智能推荐</h3>
        <span className="text-xs text-muted">
          基于使用模式和上下文
        </span>
      </div>

      {/* Recommendations list */}
      <div className="space-y-3">
        {recommendations.map((rec, index) => (
          <div
            key={rec.agentId}
            className="panel-inset p-3 hover:border-primary/40 transition-colors"
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  {index === 0 && (
                    <Zap className="h-4 w-4 text-accent" />
                  )}
                  <span className="font-medium text-heading">
                    {rec.agentName}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                    {rec.agentType}
                  </span>
                </div>

                {/* Reasons */}
                <div className="flex flex-wrap gap-1 mb-2">
                  {rec.reasons.map((reason, i) => (
                    <span
                      key={i}
                      className="text-xs px-2 py-0.5 rounded-full border border-card-border text-muted"
                    >
                      {reason}
                    </span>
                  ))}
                </div>

                {rec.description && (
                  <p className="text-xs text-muted">
                    {rec.description}
                  </p>
                )}
              </div>

              {/* Score badge */}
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
                      className="text-divider"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r="20"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                      strokeDasharray={`${rec.score * 125.6} 125.6`}
                      className="text-primary"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="data text-xs font-bold text-heading">
                      {Math.round(rec.score * 100)}
                    </span>
                  </div>
                </div>
                <TrendingUp className="h-3 w-3 text-primary mt-1" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Refresh hint */}
      <div className="mt-4 text-xs text-center text-muted">
        推荐会根据您的使用情况自动更新
      </div>
    </div>
  );
}
