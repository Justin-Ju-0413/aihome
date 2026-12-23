import { readdir, readFile, stat } from 'fs/promises';
import { join, basename } from 'path';
import type { DiscoveredAgent, IDEScanner } from './types';
import { expandPath } from './path-utils';
import { createHash } from 'crypto';

/**
 * Scanner for Claude Code agents, workflows, and plugins
 *
 * Architecture notes:
 * - Primary location: ~/.claude/ (not %APPDATA%/Claude)
 * - Workflow scripts: ~/.claude/projects/*\/workflows/scripts/*.js
 * - Plugin state: ~/.claude/plugins/store/*.json
 * - Project agents (AGENTS.md/CLAUDE.md) are in project roots, not ~/.claude/
 *
 * Test cases:
 * 1. Scan workflow scripts - extract meta.name, meta.description, meta.phases
 * 2. Scan plugin state - extract agent metadata from JSON
 * 3. Handle missing ~/.claude gracefully - return []
 * 4. Handle malformed JS/JSON gracefully - skip bad files
 * 5. Generate stable IDs from source path + name
 */
export class ClaudeCodeScanner implements IDEScanner {
  getConfigPaths(): string[] {
    // Claude Code always uses ~/.claude/ regardless of platform
    return [expandPath('~/.claude')];
  }

  async scan(): Promise<DiscoveredAgent[]> {
    const paths = this.getConfigPaths();
    const basePath = paths[0]; // Always ~/.claude

    // Check if ~/.claude exists
    try {
      await stat(basePath);
    } catch {
      // ~/.claude doesn't exist - return empty array gracefully
      return [];
    }

    const agents: DiscoveredAgent[] = [];

    // Scan workflow scripts
    try {
      const workflowAgents = await this.scanWorkflowScripts(basePath);
      agents.push(...workflowAgents);
    } catch (error) {
      // Log but don't throw - partial results are OK
      console.error('Error scanning workflow scripts:', error);
    }

    // Scan plugin store
    try {
      const pluginAgents = await this.scanPluginStore(basePath);
      agents.push(...pluginAgents);
    } catch (error) {
      console.error('Error scanning plugin store:', error);
    }

    return agents;
  }

  /**
   * Scan workflow scripts in ~/.claude/projects/*\/workflows/scripts/*.js
   */
  private async scanWorkflowScripts(basePath: string): Promise<DiscoveredAgent[]> {
    const agents: DiscoveredAgent[] = [];
    const projectsDir = join(basePath, 'projects');

    try {
      await stat(projectsDir);
    } catch {
      return []; // No projects directory
    }

    try {
      // Find all workflow scripts recursively
      const workflowScripts = await this.findWorkflowScripts(projectsDir);

      for (const scriptPath of workflowScripts) {
        try {
          const content = await readFile(scriptPath, 'utf-8');
          const agent = this.parseWorkflowScript(content, scriptPath);
          if (agent) agents.push(agent);
        } catch (error) {
          // Skip malformed files
          console.warn(`Failed to parse workflow script ${scriptPath}:`, error);
        }
      }
    } catch (error) {
      console.error('Error reading workflow scripts:', error);
    }

    return agents;
  }

  /**
   * Recursively find all workflow script files
   */
  private async findWorkflowScripts(projectsDir: string): Promise<string[]> {
    const scripts: string[] = [];

    try {
      const entries = await readdir(projectsDir, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = join(projectsDir, entry.name);

        if (entry.isDirectory()) {
          // Check if this is a workflows/scripts directory
          const scriptsDir = join(fullPath, 'workflows', 'scripts');
          try {
            const scriptFiles = await readdir(scriptsDir);
            for (const file of scriptFiles) {
              if (file.endsWith('.js')) {
                scripts.push(join(scriptsDir, file));
              }
            }
          } catch {
            // No workflows/scripts in this directory, recurse deeper
            const subScripts = await this.findWorkflowScripts(fullPath);
            scripts.push(...subScripts);
          }
        }
      }
    } catch (error) {
      // Directory read error - return what we have
    }

    return scripts;
  }

  /**
   * Parse workflow script to extract metadata
   * Looks for: meta.name, meta.description, meta.phases
   */
  private parseWorkflowScript(content: string, filePath: string): DiscoveredAgent | null {
    // Extract metadata from module.exports or export statements
    let name = basename(filePath, '.js');
    let description = 'Workflow automation script';
    const phases: string[] = [];

    // Try to extract meta.name
    const nameMatch = content.match(/meta\s*:\s*\{[^}]*name\s*:\s*['"]([^'"]+)['"]/);
    if (nameMatch) name = nameMatch[1];

    // Try to extract meta.description
    const descMatch = content.match(/meta\s*:\s*\{[^}]*description\s*:\s*['"]([^'"]+)['"]/);
    if (descMatch) description = descMatch[1];

    // Try to extract meta.phases
    const phasesMatch = content.match(/phases\s*:\s*\[([\s\S]*?)\]/);
    if (phasesMatch) {
      const phasesStr = phasesMatch[1];
      const phaseMatches = phasesStr.matchAll(/['"]([^'"]+)['"]/g);
      for (const match of phaseMatches) {
        phases.push(match[1]);
      }
    }

    // Generate stable ID from path + name
    const id = this.generateId(filePath, name);

    return {
      id,
      name,
      description,
      type: 'agent',
      source: 'claude-code',
      sourcePath: filePath,
      config: {
        scriptType: 'workflow',
      },
      metadata: {
        phases: phases.length > 0 ? phases.join(', ') : undefined,
      },
    };
  }

  /**
   * Scan plugin store in ~/.claude/plugins/store/*.json
   */
  private async scanPluginStore(basePath: string): Promise<DiscoveredAgent[]> {
    const agents: DiscoveredAgent[] = [];
    const storeDir = join(basePath, 'plugins', 'store');

    try {
      await stat(storeDir);
    } catch {
      return []; // No plugin store
    }

    try {
      const files = await readdir(storeDir);

      for (const file of files) {
        if (file.endsWith('.json')) {
          const filePath = join(storeDir, file);
          try {
            const content = await readFile(filePath, 'utf-8');
            const data = JSON.parse(content);
            const agent = this.parsePluginState(data, filePath);
            if (agent) agents.push(agent);
          } catch (error) {
            // Skip malformed JSON
            console.warn(`Failed to parse plugin state ${filePath}:`, error);
          }
        }
      }
    } catch (error) {
      console.error('Error reading plugin store:', error);
    }

    return agents;
  }

  /**
   * Parse plugin state JSON to extract agent metadata
   */
  private parsePluginState(data: Record<string, unknown>, filePath: string): DiscoveredAgent | null {
    // Plugin state structure varies - try common fields
    const name = (data.name as string) || (data.pluginName as string) || basename(filePath, '.json');
    const meta = data.meta as Record<string, unknown> | undefined;
    const description = (data.description as string) || (meta?.description as string) || 'Claude Code plugin';

    // Check if this is actually an agent-related plugin
    // Skip if it's just telemetry or usage data
    if (!data.name && !data.pluginName && !data.meta) {
      return null;
    }

    const id = this.generateId(filePath, name);

    return {
      id,
      name,
      description,
      type: 'skill',
      source: 'claude-code',
      sourcePath: filePath,
      config: {
        pluginState: true,
      },
      metadata: {
        version: (data.version as string) || undefined,
      },
    };
  }

  /**
   * Generate stable ID from source path and name
   */
  private generateId(path: string, name: string): string {
    const hash = createHash('sha256')
      .update(path + name)
      .digest('hex')
      .substring(0, 16);
    return `claude-code-${hash}`;
  }
}

/**
 * Factory function to get scanner instance
 */
export function getClaudeCodeScanner(): IDEScanner {
  return new ClaudeCodeScanner();
}
