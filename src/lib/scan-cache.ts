// src/lib/scan-cache.ts
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, unlinkSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import type { AgentNode } from './types';

// 允许通过环境变量重定向缓存目录（测试隔离用；生产默认 ~/.aihome/scan-cache）
const CACHE_DIR = process.env.AIHOME_SCAN_CACHE_DIR || join(homedir(), '.aihome', 'scan-cache');
const CACHE_FILE = join(CACHE_DIR, 'scan-cache.json');

export interface ScanFingerprint {
  mtimeMs: number;
  size: number;
}

export interface ParseOutcome {
  node: AgentNode;
  depNames: string[];
}

export interface ScanStats {
  filesChecked: number;
  cacheHits: number;
  cacheMisses: number;
}

export interface ScanDirEntry {
  count: AgentNode['associatedFiles'];
}

interface FileEntry {
  fp: ScanFingerprint;
  node: AgentNode;
  depNames: string[];
}

interface DirEntry {
  dirMtimeMs: number;
  count: AgentNode['associatedFiles'];
}

interface PersistedCache {
  files: Array<[string, FileEntry]>;
  dirs: Array<[string, DirEntry]>;
  version: string;
}

function plainCloneNode(n: AgentNode): AgentNode {
  return {
    ...n,
    // `?? []` 容忍最小化 stub 节点（如测试中的 `{ name: 'a' } as never`）；
    // 正式扫描产生的 node 恒为完整 AgentNode，此处对真实数据是行为中性的。
    dependencies: [...(n.dependencies ?? [])],
    calledBy: [...(n.calledBy ?? [])],
    position: { ...n.position },
  };
}

export class ScanCache {
  private files = new Map<string, FileEntry>();
  private dirs = new Map<string, DirEntry>();
  private current = { filesChecked: 0, cacheHits: 0, cacheMisses: 0 };
  private loaded = false;

  /**
   * Load persisted cache from disk
   */
  private loadFromDisk() {
    if (this.loaded) return;
    this.loaded = true;

    try {
      if (existsSync(CACHE_FILE)) {
        const data = readFileSync(CACHE_FILE, 'utf-8');
        const persisted: PersistedCache = JSON.parse(data);

        if (persisted.version === '1.0') {
          // 合并而非替换：惰性加载前已通过 setFile/setDir 写入的内存条目优先保留
          const diskFiles = new Map(persisted.files);
          for (const [k, v] of this.files) diskFiles.set(k, v);
          this.files = diskFiles;
          const diskDirs = new Map(persisted.dirs);
          for (const [k, v] of this.dirs) diskDirs.set(k, v);
          this.dirs = diskDirs;
        }
      }
    } catch (error) {
      console.error('Failed to load scan cache:', error);
    }
  }

  /**
   * Save cache to disk atomically
   */
  saveToDisk() {
    try {
      // Ensure cache directory exists
      if (!existsSync(CACHE_DIR)) {
        mkdirSync(CACHE_DIR, { recursive: true });
      }

      const persisted: PersistedCache = {
        files: Array.from(this.files.entries()),
        dirs: Array.from(this.dirs.entries()),
        version: '1.0',
      };

      // Write to temp file first
      const tempFile = `${CACHE_FILE}.tmp`;
      writeFileSync(tempFile, JSON.stringify(persisted));

      // Atomic rename
      try {
        renameSync(tempFile, CACHE_FILE);
      } catch {
        // Windows fallback: delete then rename
        if (existsSync(CACHE_FILE)) {
          unlinkSync(CACHE_FILE);
        }
        renameSync(tempFile, CACHE_FILE);
      }
    } catch (error) {
      console.error('Failed to save scan cache:', error);
    }
  }

  fileFingerprint(p: { mtimeMs: number; size: number }): ScanFingerprint {
    return { mtimeMs: p.mtimeMs, size: p.size };
  }

  getFile(path: string, fp: ScanFingerprint): ParseOutcome | null {
    // Lazy load on first access
    if (!this.loaded) {
      this.loadFromDisk();
    }

    this.current.filesChecked += 1;
    const e = this.files.get(path);
    if (e && e.fp.mtimeMs === fp.mtimeMs && e.fp.size === fp.size) {
      this.current.cacheHits += 1;
      return { node: plainCloneNode(e.node), depNames: [...e.depNames] };
    }
    this.current.cacheMisses += 1;
    return null;
  }

  setFile(path: string, fp: ScanFingerprint, outcome: ParseOutcome): void {
    this.files.set(path, { fp, node: outcome.node, depNames: outcome.depNames });
  }

  getDir(dirPath: string, dirMtimeMs: number): ScanDirEntry | null {
    const e = this.dirs.get(dirPath);
    if (e && e.dirMtimeMs === dirMtimeMs) return { count: e.count };
    return null;
  }

  setDir(dirPath: string, dirMtimeMs: number, entry: ScanDirEntry): void {
    this.dirs.set(dirPath, { dirMtimeMs, count: entry.count });
  }

  get stats(): ScanStats {
    return { ...this.current };
  }

  /**
   * Clear entire cache
   */
  clear() {
    this.files.clear();
    this.dirs.clear();
    this.current = { filesChecked: 0, cacheHits: 0, cacheMisses: 0 };
    this.loaded = false;

    try {
      if (existsSync(CACHE_FILE)) {
        unlinkSync(CACHE_FILE);
      }
    } catch (error) {
      console.error('Failed to clear cache file:', error);
    }
  }
}