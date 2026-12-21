// Recommendation engine types

export interface RecommendationContext {
  currentFiles?: string[];
  recentOperations?: string[];
  projectType?: string;
  userIntent?: string;
}

export interface AgentRecommendation {
  agentId: string;
  agentName: string;
  agentType: 'agent' | 'skill';
  score: number;
  reasons: string[];
  description?: string;
  sourcePath?: string;
}

export interface ScoringFactors {
  contextMatch: number;      // 0-1: how well agent matches current context
  usageFrequency: number;     // 0-1: how often this agent is used
  successRate: number;        // 0-1: historical success rate
  recency: number;            // 0-1: how recently it was used
  similarity: number;         // 0-1: similarity to successful past invocations
}
