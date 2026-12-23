// IDE Integration types

export interface DiscoveredAgent {
  id: string;
  name: string;
  description: string;
  type: 'agent' | 'skill' | 'rule' | 'cascade';
  source: 'claude-code' | 'cursor' | 'windsurf' | 'other';
  sourcePath: string;
  config?: Record<string, unknown>;
  metadata?: {
    created?: string;
    modified?: string;
    version?: string;
    author?: string;
    phases?: string;
    [key: string]: string | undefined;
  };
}

export interface IDEScanner {
  scan(): Promise<DiscoveredAgent[]>;
  getConfigPaths(): string[];
  validateConfig?(path: string): Promise<boolean>;
}

export interface ScanResult {
  source: string;
  agents: DiscoveredAgent[];
  scannedAt: string;
  error?: string;
}

export interface IntegrationStatus {
  'claude-code': {
    available: boolean;
    agentCount: number;
    lastScan?: string;
  };
  cursor: {
    available: boolean;
    agentCount: number;
    lastScan?: string;
  };
  windsurf: {
    available: boolean;
    agentCount: number;
    lastScan?: string;
  };
}
