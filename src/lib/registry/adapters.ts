import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import type { Registry } from './registry';

export type PlatformAdapter = {
  name: string;
  displayName: string;
  skillDir: string;
  isInstalled: () => boolean;
};

const home = process.env.AIHOME_CENTER_HOME || os.homedir();
export const BUILTIN_ADAPTERS: PlatformAdapter[] = [
  {
    name: 'claude-code',
    displayName: 'Claude Code',
    skillDir: path.join(home, '.claude', 'skills'),
    isInstalled: () => fs.existsSync(path.join(home, '.claude')),
  },
  {
    name: 'codex',
    displayName: 'OpenAI Codex',
    skillDir: path.join(home, '.codex', 'skills'),
    isInstalled: () => fs.existsSync(path.join(home, '.codex')),
  },
  {
    name: 'opencode',displayName:'OpenCode',skillDir:path.join(home,'.config','opencode','skills'),
    isInstalled:()=>fs.existsSync(path.join(home,'.config','opencode')),
  },
  {
    name:'hermes',displayName:'Hermes',skillDir:path.join(home,'.hermes','skills'),
    isInstalled:()=>fs.existsSync(path.join(home,'.hermes')),
  },
  {
    name: 'workbuddy',
    displayName: 'WorkBuddy',
    skillDir: path.join(home, '.workbuddy', 'skills'),
    isInstalled: () => fs.existsSync(path.join(home, '.workbuddy')),
  },
];

export function detectInstalled(): PlatformAdapter[] {
  return BUILTIN_ADAPTERS.filter((a) => a.isInstalled());
}

export function ensurePlatformsRegistered(reg: Registry): void {
  for (const adapter of detectInstalled()) {
    reg.registerPlatform(adapter.name, adapter.skillDir);
  }
}

/** 链接归属检测：目标是 symlink 且 realpath 等于规范目录 → 注册表管理 */
export function isManagedLink(targetPath: string, canonicalDir: string): boolean {
  try {
    const stat = fs.lstatSync(targetPath);
    if (!stat.isSymbolicLink()) return false;
    const resolved = fs.realpathSync(targetPath);
    const canonical = fs.realpathSync(canonicalDir);
    return resolved === canonical;
  } catch {
    return false;
  }
}
