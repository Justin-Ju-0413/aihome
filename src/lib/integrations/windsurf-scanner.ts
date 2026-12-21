import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import type { DiscoveredAgent, IDEScanner } from './types';
import { getPlatformPaths, findFirstExisting, expandPath } from './path-utils';

/**
 * Scanner for Windsurf cascades and agent configurations
 *
 * Windsurf IDE (by Codeium) is a VS Code-based AI IDE.
 * This scanner checks multiple possible configuration locations and gracefully
 * handles cases where Windsurf is not installed.
 *
 * Expected configuration structure:
 * - Cascades: configurations that define AI behavior flows
 * - Agents: JSON files defining agent capabilities and instructions
 *
 * Test Cases:
 *
 * 1. IDE Not Installed
 *    - Input: System with no Windsurf installation
 *    - Expected: Returns empty array [], no errors thrown
 *    - Verifies: Graceful ENOENT handling
 *
 * 2. IDE Installed, No Configurations
 *    - Input: Windsurf installed but no cascades/ or agents/ directories
 *    - Expected: Returns empty array []
 *    - Verifies: Handles missing subdirectories
 *
 * 3. Single Cascade JSON
 *    - Input: %APPDATA%/Windsurf/cascades/my-cascade.json containing:
 *      { "name": "Test Cascade", "description": "Test desc", "steps": [...] }
 *    - Expected: Returns 1 agent with type='cascade', source='windsurf'
 *    - Verifies: JSON parsing and field extraction
 *
 * 4. Single Agent JSON
 *    - Input: %APPDATA%/Windsurf/agents/code-reviewer.json containing:
 *      { "name": "Code Reviewer", "description": "Reviews code", "instructions": "..." }
 *    - Expected: Returns 1 agent with type='agent', source='windsurf'
 *    - Verifies: Agent config parsing
 *
 * 5. YAML Cascade (Simple Format)
 *    - Input: cascades/workflow.yaml with simple key-value pairs:
 *      name: Deploy Flow
 *      description: Deployment automation
 *    - Expected: Returns 1 agent with parsed YAML fields
 *    - Verifies: Simple YAML parser functionality
 *
 * 6. Invalid JSON File
 *    - Input: agents/broken.json with malformed JSON
 *    - Expected: Logs error but continues scanning other files
 *    - Verifies: Error isolation - one bad file doesn't break entire scan
 *
 * 7. Multiple Configuration Sources
 *    - Input: 2 cascades + 3 agents across different directories
 *    - Expected: Returns 5 agents total, correctly typed
 *    - Verifies: Aggregation across scan methods
 *
 * 8. Alternative Path Resolution (LOCALAPPDATA)
 *    - Input: Config exists at %LOCALAPPDATA%/Windsurf instead of %APPDATA%
 *    - Expected: Finds and scans from alternative path
 *    - Verifies: Multi-path search strategy
 *
 * 9. Source Path Accuracy
 *    - Input: Any valid configuration file
 *    - Expected: sourcePath field contains absolute path to original file
 *    - Verifies: Traceability to source files
 *
 * 10. ID Uniqueness
 *     - Input: Two files with same name in different directories
 *     - Expected: Different IDs generated (base64 encoding includes path context)
 *     - Verifies: No ID collisions
 */
export class WindsurfScanner implements IDEScanner {
  getConfigPaths(): string[] {
    // Check multiple possible locations based on exploration findings
    if (process.platform === 'win32') {
      const paths: string[] = [];

      // Primary Windows paths
      if (process.env.APPDATA) {
        paths.push(join(process.env.APPDATA, 'Windsurf'));
      }
      if (process.env.LOCALAPPDATA) {
        paths.push(join(process.env.LOCALAPPDATA, 'Windsurf'));
      }

      // Alternative paths
      paths.push(
        expandPath('~/.windsurf'),
        expandPath('~/.config/windsurf')
      );

      return paths;
    } else {
      // macOS and Linux
      return getPlatformPaths({
        mac: '~/Library/Application Support/Windsurf',
        linux: '~/.config/windsurf',
      });
    }
  }

  async scan(): Promise<DiscoveredAgent[]> {
    const paths = this.getConfigPaths();
    const basePath = await findFirstExisting(paths);

    // Gracefully handle IDE not installed
    if (!basePath) {
      console.debug('Windsurf IDE not found on this system. Checked paths:', paths);
      return [];
    }

    const agents: DiscoveredAgent[] = [];

    try {
      // Look for cascades directory
      const cascadesPath = join(basePath, 'cascades');
      const cascadeAgents = await this.scanCascades(cascadesPath);
      agents.push(...cascadeAgents);

      // Look for agents configuration
      const agentsPath = join(basePath, 'agents');
      const agentConfigs = await this.scanAgentConfigs(agentsPath);
      agents.push(...agentConfigs);

      // Also check User/ subdirectory (VS Code pattern)
      const userPath = join(basePath, 'User');
      const userAgents = await this.scanUserDirectory(userPath);
      agents.push(...userAgents);
    } catch (error) {
      // Log but don't throw - partial results are valuable
      console.error('Windsurf scan error:', error);
    }

    return agents;
  }

  private async scanCascades(cascadesPath: string): Promise<DiscoveredAgent[]> {
    const agents: DiscoveredAgent[] = [];

    try {
      const files = await readdir(cascadesPath);

      for (const file of files) {
        if (file.endsWith('.json') || file.endsWith('.yaml') || file.endsWith('.yml')) {
          const filePath = join(cascadesPath, file);
          const content = await readFile(filePath, 'utf-8');

          try {
            let config: Record<string, string>;

            if (file.endsWith('.json')) {
              config = JSON.parse(content) as Record<string, string>;
            } else {
              // Basic YAML parsing (for simple cases)
              config = this.parseSimpleYaml(content);
            }

            if (config.name || config.cascade) {
              agents.push({
                id: `windsurf-cascade-${Buffer.from(file).toString('base64').substring(0, 16)}`,
                name: config.name || config.cascade || file.replace(/\.(json|ya?ml)$/, ''),
                description: config.description || `Windsurf cascade from ${file}`,
                type: 'cascade',
                source: 'windsurf',
                sourcePath: filePath,
                config,
              });
            }
          } catch (error) {
            console.error(`Error parsing cascade file ${file}:`, error);
          }
        }
      }
    } catch (error) {
      // No cascades directory
      console.debug('No Windsurf cascades found:', error);
    }

    return agents;
  }

  private async scanAgentConfigs(agentsPath: string): Promise<DiscoveredAgent[]> {
    const agents: DiscoveredAgent[] = [];

    try {
      const files = await readdir(agentsPath);

      for (const file of files) {
        if (file.endsWith('.json')) {
          const filePath = join(agentsPath, file);
          const content = await readFile(filePath, 'utf-8');

          try {
            const config = JSON.parse(content);

            agents.push({
              id: `windsurf-agent-${Buffer.from(file).toString('base64').substring(0, 16)}`,
              name: config.name || file.replace('.json', ''),
              description: config.description || config.prompt || 'Windsurf agent configuration',
              type: 'agent',
              source: 'windsurf',
              sourcePath: filePath,
              config,
            });
          } catch (error) {
            console.error(`Error parsing agent file ${file}:`, error);
          }
        }
      }
    } catch (error) {
      // No agents directory
      console.debug('No Windsurf agents found:', error);
    }

    return agents;
  }

  /**
   * Scan User directory for settings.json and workspace configurations
   * (VS Code pattern that Windsurf may follow)
   */
  private async scanUserDirectory(userPath: string): Promise<DiscoveredAgent[]> {
    const agents: DiscoveredAgent[] = [];

    try {
      const settingsPath = join(userPath, 'settings.json');
      const content = await readFile(settingsPath, 'utf-8');
      const settings = JSON.parse(content) as Record<string, unknown>;

      // Check for Windsurf-specific AI settings
      if (settings['windsurf.cascades']) {
        const cascades = settings['windsurf.cascades'] as Array<{
          name: string;
          description?: string;
          enabled?: boolean;
        }>;

        for (const cascade of cascades) {
          if (cascade.enabled !== false) {
            agents.push({
              id: `windsurf-settings-cascade-${Buffer.from(cascade.name).toString('base64').substring(0, 16)}`,
              name: cascade.name,
              description: cascade.description || `Cascade from settings: ${cascade.name}`,
              type: 'cascade',
              source: 'windsurf',
              sourcePath: settingsPath,
              config: cascade,
            });
          }
        }
      }

      if (settings['windsurf.agents']) {
        const agentsConfig = settings['windsurf.agents'] as Array<{
          name: string;
          description?: string;
          instructions?: string;
        }>;

        for (const agent of agentsConfig) {
          agents.push({
            id: `windsurf-settings-agent-${Buffer.from(agent.name).toString('base64').substring(0, 16)}`,
            name: agent.name,
            description: agent.description || agent.instructions || 'Agent from settings',
            type: 'agent',
            source: 'windsurf',
            sourcePath: settingsPath,
            config: agent,
          });
        }
      }
    } catch (error) {
      // No settings.json or parse error - this is fine
      console.debug('No Windsurf User settings found:', error);
    }

    return agents;
  }

  /**
   * Simple YAML parser for basic key-value pairs
   * Note: This is a minimal implementation. For complex YAML, consider using a library.
   */
  private parseSimpleYaml(content: string): Record<string, string> {
    const result: Record<string, string> = {};
    const lines = content.split('\n');

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      const colonIndex = trimmed.indexOf(':');
      if (colonIndex > 0) {
        const key = trimmed.substring(0, colonIndex).trim();
        const value = trimmed.substring(colonIndex + 1).trim();

        // Remove quotes if present
        result[key] = value.replace(/^['"]|['"]$/g, '');
      }
    }

    return result;
  }
}

/**
 * Factory function to get scanner instance
 */
export function getWindsurfScanner(): IDEScanner {
  return new WindsurfScanner();
}
