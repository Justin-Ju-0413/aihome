import * as fs from 'fs';
import * as path from 'path';
import type { Checkpoint, ScannedEvent } from '../types';
import { calculateCost, type ModelPricing } from '../pricing';

export function scanCodex(
  dir: string,
  cp: Checkpoint,
  pricingProvider: (model: string) => ModelPricing | null
): { events: ScannedEvent[]; checkpoint: Checkpoint } {
  const events: ScannedEvent[] = [];
  let maxMtime = cp.mtime;
  const boundary = new Map<string,number>();
  const walk = (d: string) => {
    if (!fs.existsSync(d)) return;
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.isFile() && entry.name.endsWith('.jsonl')) scanFile(p);
    }
  };
  const scanFile = (file: string) => {
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      return;
    }
    if (stat.mtimeMs < cp.mtime) return;
    const name=path.relative(dir,file);
    // Distinct logs can share a filesystem timestamp. Only skip an entry
    // known to have already been scanned at that exact boundary and size.
    if(stat.mtimeMs===cp.mtime && cp.boundary?.[name]===stat.size){
      if(maxMtime===cp.mtime)boundary.set(name,stat.size);
      return;
    }
    let currentModel = 'unknown';
    let sessionId: string | undefined;
    let project: string | undefined;
    let lines: string[];
    try {
      lines = fs.readFileSync(file, 'utf-8').split('\n');
    } catch {
      return;
    }
    if (stat.mtimeMs > maxMtime) {
      maxMtime = stat.mtimeMs;
      boundary.clear();
    }
    if(stat.mtimeMs===maxMtime)boundary.set(name,stat.size);
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let d: Record<string, unknown>;
      try {
        d = JSON.parse(trimmed) as Record<string, unknown>;
      } catch {
        return;
      }
      const payload = (d.payload ?? {}) as Record<string, unknown>;
      if(d.type==='session_meta' && typeof payload.id==='string') sessionId=payload.id;
      if((d.type==='session_meta'||d.type==='turn_context') && typeof payload.cwd==='string')project=payload.cwd;
      const model = payload.model;
      if (typeof model === 'string' && model) currentModel = model;
      if (payload.type !== 'token_count') return;
      const info = payload.info as
        | { last_token_usage?: Record<string, number> }
        | null
        | undefined;
      const usage = info?.last_token_usage;
      if (!usage) return;
      const input = Number(usage.input_tokens) || 0;
      const output = Number(usage.output_tokens) || 0;
      const cacheRead = Number(usage.cached_input_tokens) || 0;
      const pricing = pricingProvider(currentModel);
      const rawTs = d.timestamp;
      const parsed = typeof rawTs === 'string' ? Date.parse(rawTs) : NaN;
      const timestamp = Number.isFinite(parsed) ? parsed : Number(rawTs) || 0;
      events.push({
        rawId: `${path.basename(file)}:${String(d.id ?? idx)}`,
        source: 'codex',
        provider: 'codex',
        model: currentModel,
        inputTokens: input,
        outputTokens: output,
        cacheReadTokens: cacheRead,
        cacheWriteTokens: 0,
        costUsd: pricing
          ? calculateCost({ input, output, cacheRead, cacheWrite: 0 }, pricing)
          : 0,
        sessionId: d.session_id == null ? sessionId : String(d.session_id),
        ...(project ? {project} : {}),
        timestamp,
      });
    });
  };
  walk(dir);
  return { events, checkpoint: { ts: cp.ts, mtime: maxMtime, boundary:Object.fromEntries(boundary) } };
}
