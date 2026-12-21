import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import type { DiscoveredAgent, IDEScanner } from './types';
import { getPlatformPaths, findFirstExisting } from './path-utils';

/**
 * Scanner for Cursor AI rules and configurations
 */
export class CursorScanner implements IDEScanner {
  getConfigPaths(): string[] {
    return getPlatformPaths({
      win: '%APPDATA%/Cursor/User',
      mac: '~/Library/Application Support/Cursor/User',
      linux: '~/.config/Cursor/User',
    });
  }

  async scan(): Promise<DiscoveredAgent[]> {
    const paths = this.getConfigPaths();
    const basePath = await findFirstExisting(paths);

    if (!basePath) {
      return [];
    }

    const agents: DiscoveredAgent[] = [];

    try {
      // Look for .cursorrules files in workspace settings
      const rulesAgents = await this.scanCursorRules(basePath);
      agents.push(...rulesAgents);

      // Look for globalStorage with AI configurations
      const globalStoragePath = join(basePath, 'globalStorage');
      const storageAgents = await this.scanGlobalStorage(globalStoragePath);
      agents.push(...storageAgents);
    } catch (error) {
      console.error('Cursor scan error:', error);
    }

    return agents;
  }

  private async scanCursorRules(basePath: string): Promise<DiscoveredAgent[]> {
    const agents: DiscoveredAgent[] = [];

    try {
      // Check for workspace-level .cursorrules
      const settingsPath = join(basePath, 'settings.json');
      const settingsContent = await readFile(settingsPath, 'utf-8');
      const settings = JSON.parse(settingsContent);

      // Extract AI rules from settings
      if (settings['cursor.aiRules']) {
        agents.push({
          id: 'cursor-ai-rules',
          name: 'Cursor AI Rules',
          description: 'Global AI behavior rules for Cursor',
          type: 'rule',
          source: 'cursor',
          sourcePath: settingsPath,
          config: {
            rules: settings['cursor.aiRules'],
          },
        });
      }

      // Check for custom agent configurations
      if (settings['cursor.customAgents']) {
        const customAgents = settings['cursor.customAgents'] as Array<{
          name: string;
          description?: string;
          prompt?: string;
        }>;

        for (const agent of customAgents) {
          agents.push({
            id: `cursor-custom-${Buffer.from(agent.name).toString('base64').substring(0, 16)}`,
            name: agent.name,
            description: agent.description || 'Custom Cursor agent',
            type: 'agent',
            source: 'cursor',
            sourcePath: settingsPath,
            config: agent,
          });
        }
      }
    } catch (error) {
      // No settings.json or parse error
      console.debug('No Cursor settings found:', error);
    }

    return agents;
  }

  private async scanGlobalStorage(storagePath: string): Promise<DiscoveredAgent[]> {
    const agents: DiscoveredAgent[] = [];

    try {
      const entries = await readdir(storagePath, { withFileTypes: true });

      for (const entry of entries) {
        if (entry.isDirectory()) {
          // Look for AI-related storage directories
          if (entry.name.includes('cursor') || entry.name.includes('ai')) {
            const dirPath = join(storagePath, entry.name);
            const configFile = join(dirPath, 'config.json');

            try {
              const configContent = await readFile(configFile, 'utf-8');
              const config = JSON.parse(configContent) as Record<string, unknown>;

              if (config.agents || config.rules) {
                agents.push({
                  id: `cursor-storage-${entry.name}`,
                  name: (config.name as string) || entry.name,
                  description: (config.description as string) || 'Cursor AI configuration',
                  type: 'agent',
                  source: 'cursor',
                  sourcePath: configFile,
                  config,
                });
              }
            } catch {
              // No config.json in this directory
            }
          }
        }
      }
    } catch (error) {
      // No globalStorage directory
      console.debug('No Cursor global storage found:', error);
    }

    return agents;
  }
}

/**
 * Factory function to get scanner instance
 */
export function getCursorScanner(): IDEScanner {
  return new CursorScanner();
}
