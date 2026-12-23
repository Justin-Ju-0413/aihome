import type { DiscoveredAgent, ScanResult, IntegrationStatus, IDEScanner } from './types';
import { getClaudeCodeScanner } from './claude-code-scanner';
import { getCursorScanner } from './cursor-scanner';
import { getWindsurfScanner } from './windsurf-scanner';

/**
 * Central integration manager for all IDE scanners
 */
export class IntegrationManager {
  private scanners: Map<string, IDEScanner>;
  private cache: Map<string, ScanResult>;
  private cacheExpiry: number = 5 * 60 * 1000; // 5 minutes

  constructor() {
    this.scanners = new Map([
      ['claude-code', getClaudeCodeScanner()],
      ['cursor', getCursorScanner()],
      ['windsurf', getWindsurfScanner()],
    ]);
    this.cache = new Map();
  }

  /**
   * Scan a specific IDE source
   */
  async scanSource(source: string): Promise<ScanResult> {
    // Check cache first
    const cached = this.cache.get(source);
    if (cached) {
      const age = Date.now() - new Date(cached.scannedAt).getTime();
      if (age < this.cacheExpiry) {
        return cached;
      }
    }

    const scanner = this.scanners.get(source);
    if (!scanner) {
      return {
        source,
        agents: [],
        scannedAt: new Date().toISOString(),
        error: `Unknown source: ${source}`,
      };
    }

    try {
      const agents = await scanner.scan();
      const result: ScanResult = {
        source,
        agents,
        scannedAt: new Date().toISOString(),
      };

      this.cache.set(source, result);
      return result;
    } catch (error) {
      const result: ScanResult = {
        source,
        agents: [],
        scannedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      return result;
    }
  }

  /**
   * Scan all IDE sources
   */
  async scanAll(): Promise<ScanResult[]> {
    const sources = Array.from(this.scanners.keys());
    const results = await Promise.all(sources.map(source => this.scanSource(source)));
    return results;
  }

  /**
   * Get integration status for all sources
   */
  async getStatus(): Promise<IntegrationStatus> {
    const results = await this.scanAll();

    const status: IntegrationStatus = {
      'claude-code': {
        available: false,
        agentCount: 0,
      },
      'cursor': {
        available: false,
        agentCount: 0,
      },
      'windsurf': {
        available: false,
        agentCount: 0,
      },
    };

    for (const result of results) {
      if (result.source === 'claude-code') {
        status['claude-code'] = {
          available: !result.error && result.agents.length > 0,
          agentCount: result.agents.length,
          lastScan: result.scannedAt,
        };
      } else if (result.source === 'cursor') {
        status.cursor = {
          available: !result.error && result.agents.length > 0,
          agentCount: result.agents.length,
          lastScan: result.scannedAt,
        };
      } else if (result.source === 'windsurf') {
        status.windsurf = {
          available: !result.error && result.agents.length > 0,
          agentCount: result.agents.length,
          lastScan: result.scannedAt,
        };
      }
    }

    return status;
  }

  /**
   * Get all discovered agents from all sources
   */
  async getAllAgents(): Promise<DiscoveredAgent[]> {
    const results = await this.scanAll();
    return results.flatMap(r => r.agents);
  }

  /**
   * Clear cache for a specific source or all sources
   */
  clearCache(source?: string): void {
    if (source) {
      this.cache.delete(source);
    } else {
      this.cache.clear();
    }
  }
}

// Singleton instance
let instance: IntegrationManager | null = null;

export function getIntegrationManager(): IntegrationManager {
  if (!instance) {
    instance = new IntegrationManager();
  }
  return instance;
}
