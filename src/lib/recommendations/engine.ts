import type { RecommendationContext, AgentRecommendation, ScoringFactors } from './types';
import type { AgentMetrics } from '../monitoring/types';
import { MonitoringCollector } from '../monitoring/collector';

/**
 * Recommendation engine - suggests relevant agents based on context
 */
export class RecommendationEngine {
  /**
   * Get agent recommendations based on context
   */
  static async getRecommendations(
    context: RecommendationContext,
    limit: number = 5
  ): Promise<AgentRecommendation[]> {
    // Get available agents (from monitoring metrics)
    const metrics = MonitoringCollector.getAgentMetrics();

    // Score each agent
    const scored = metrics.map(metric => {
      const factors = this.calculateScoringFactors(metric, context);
      const score = this.calculateFinalScore(factors);
      const reasons = this.generateReasons(factors);

      return {
        agentId: metric.agentId,
        agentName: metric.agentName,
        agentType: 'agent' as const,
        score,
        reasons,
      };
    });

    // Sort by score and return top N
    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  /**
   * Calculate scoring factors for an agent
   */
  private static calculateScoringFactors(
    metric: AgentMetrics,
    context: RecommendationContext
  ): ScoringFactors {
    // Context match: analyze agent name against context
    const contextMatch = this.scoreContextMatch(metric.agentName, context);

    // Usage frequency: normalize invocations (assume max 100 for normalization)
    const usageFrequency = Math.min(metric.invocations / 100, 1);

    // Success rate
    const successRate =
      metric.invocations > 0
        ? metric.successCount / metric.invocations
        : 0.5; // neutral if no data

    // Recency: score based on last invocation (within last 7 days = 1.0)
    const recency = this.scoreRecency(metric.lastInvoked);

    // Similarity: for now, simplified (could compare with successful past contexts)
    const similarity = 0.5; // neutral baseline

    return {
      contextMatch,
      usageFrequency,
      successRate,
      recency,
      similarity,
    };
  }

  /**
   * Score how well agent matches current context
   */
  private static scoreContextMatch(
    agentName: string,
    context: RecommendationContext
  ): number {
    let score = 0;
    const name = agentName.toLowerCase();

    // Check file extensions
    if (context.currentFiles) {
      const extensions = context.currentFiles.map(f => f.split('.').pop()?.toLowerCase());

      if (extensions.includes('ts') || extensions.includes('tsx')) {
        if (name.includes('typescript') || name.includes('react')) score += 0.3;
      }
      if (extensions.includes('py')) {
        if (name.includes('python')) score += 0.3;
      }
      if (extensions.includes('md')) {
        if (name.includes('doc') || name.includes('write')) score += 0.3;
      }
    }

    // Check recent operations
    if (context.recentOperations) {
      if (context.recentOperations.some(op => op.includes('test'))) {
        if (name.includes('test')) score += 0.3;
      }
      if (context.recentOperations.some(op => op.includes('review'))) {
        if (name.includes('review') || name.includes('lint')) score += 0.3;
      }
      if (context.recentOperations.some(op => op.includes('deploy'))) {
        if (name.includes('deploy') || name.includes('ci')) score += 0.3;
      }
    }

    // Check project type
    if (context.projectType) {
      const type = context.projectType.toLowerCase();
      if (type.includes('web') && name.includes('web')) score += 0.2;
      if (type.includes('api') && name.includes('api')) score += 0.2;
      if (type.includes('data') && name.includes('data')) score += 0.2;
    }

    // Check user intent keywords
    if (context.userIntent) {
      const intent = context.userIntent.toLowerCase();
      const keywords = intent.split(/\s+/);

      for (const keyword of keywords) {
        if (name.includes(keyword)) {
          score += 0.4;
          break;
        }
      }
    }

    return Math.min(score, 1);
  }

  /**
   * Score based on recency of last invocation
   */
  private static scoreRecency(lastInvoked?: string): number {
    if (!lastInvoked) return 0;

    const lastTime = new Date(lastInvoked).getTime();
    const now = Date.now();
    const daysSince = (now - lastTime) / (1000 * 60 * 60 * 24);

    // Exponential decay: 1.0 for today, 0.5 after 7 days, 0 after 30 days
    if (daysSince <= 1) return 1.0;
    if (daysSince >= 30) return 0;

    return Math.exp(-daysSince / 10);
  }

  /**
   * Calculate final weighted score
   */
  private static calculateFinalScore(factors: ScoringFactors): number {
    const weights = {
      contextMatch: 0.35,
      usageFrequency: 0.20,
      successRate: 0.25,
      recency: 0.15,
      similarity: 0.05,
    };

    return (
      factors.contextMatch * weights.contextMatch +
      factors.usageFrequency * weights.usageFrequency +
      factors.successRate * weights.successRate +
      factors.recency * weights.recency +
      factors.similarity * weights.similarity
    );
  }

  /**
   * Generate human-readable reasons for recommendation
   */
  private static generateReasons(factors: ScoringFactors): string[] {
    const reasons: string[] = [];

    if (factors.contextMatch > 0.5) {
      reasons.push('匹配当前工作环境');
    }

    if (factors.usageFrequency > 0.3) {
      reasons.push('常用 agent');
    }

    if (factors.successRate > 0.8) {
      reasons.push('高成功率');
    }

    if (factors.recency > 0.7) {
      reasons.push('最近使用过');
    }

    if (reasons.length === 0) {
      reasons.push('可能有帮助');
    }

    return reasons;
  }
}
