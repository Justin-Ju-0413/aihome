import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { UsageCache, USAGE_RETENTION_DAYS } from './cache';
import type { ScannedEvent } from './types';

describe('UsageCache retention (P0-3)', () => {
  let tempDir: string;
  let cachePath: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'usage-cache-test-'));
    cachePath = join(tempDir, 'test.db');
  });

  afterEach(() => {
    try {
      rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  });

  it('purges events older than USAGE_RETENTION_DAYS', () => {
    const cache = UsageCache.open(cachePath);
    const now = Date.now();
    const oldTimestamp = now - (USAGE_RETENTION_DAYS + 1) * 24 * 3600_000; // 91 days ago
    const recentTimestamp = now - 30 * 24 * 3600_000; // 30 days ago

    // Insert old event
    const oldEvent: ScannedEvent = {
      rawId: 'old-event',
      source: 'claude',
      provider: 'anthropic',
      model: 'claude-sonnet-4-6',
      inputTokens: 1000,
      outputTokens: 500,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0.01,
      timestamp: oldTimestamp,
    };

    // Insert recent event
    const recentEvent: ScannedEvent = {
      rawId: 'recent-event',
      source: 'claude',
      provider: 'anthropic',
      model: 'claude-sonnet-4-6',
      inputTokens: 1000,
      outputTokens: 500,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0.01,
      timestamp: recentTimestamp,
    };

    cache.insertEvents([oldEvent, recentEvent]);

    // Verify both events exist
    const beforePurge = cache.queryEvents(['claude'], 0);
    expect(beforePurge).toHaveLength(2);

    // Purge expired
    const deleted = cache.purgeExpired(now);
    expect(deleted).toBe(1); // Only old event should be deleted

    // Verify only recent event remains
    const afterPurge = cache.queryEvents(['claude'], 0);
    expect(afterPurge).toHaveLength(1);
    expect(afterPurge[0].rawId).toBe('recent-event');

    cache.close();
  });

  it('preserves events within retention window', () => {
    const cache = UsageCache.open(cachePath);
    const now = Date.now();
    const withinWindow = now - 30 * 24 * 3600_000; // 30 days ago

    const event: ScannedEvent = {
      rawId: 'within-window',
      source: 'codex',
      provider: 'anthropic',
      model: 'claude-sonnet-4-6',
      inputTokens: 2000,
      outputTokens: 1000,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0.02,
      timestamp: withinWindow,
    };

    cache.insertEvents([event]);

    // Purge should not delete
    const deleted = cache.purgeExpired(now);
    expect(deleted).toBe(0);

    // Verify event still exists
    const events = cache.queryEvents(['codex'], 0);
    expect(events).toHaveLength(1);
    expect(events[0].rawId).toBe('within-window');

    cache.close();
  });

  it('purges multiple old events at once', () => {
    const cache = UsageCache.open(cachePath);
    const now = Date.now();
    const oldTimestamp = now - (USAGE_RETENTION_DAYS + 10) * 24 * 3600_000; // 100 days ago

    const oldEvents: ScannedEvent[] = Array.from({ length: 10 }, (_, i) => ({
      rawId: `old-event-${i}`,
      source: 'opencode' as const,
      provider: 'openai',
      model: 'gpt-4o',
      inputTokens: 1000,
      outputTokens: 500,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0.01,
      timestamp: oldTimestamp,
    }));

    cache.insertEvents(oldEvents);

    // Verify all inserted
    const beforePurge = cache.queryEvents(['opencode'], 0);
    expect(beforePurge).toHaveLength(10);

    // Purge all
    const deleted = cache.purgeExpired(now);
    expect(deleted).toBe(10);

    // Verify all deleted
    const afterPurge = cache.queryEvents(['opencode'], 0);
    expect(afterPurge).toHaveLength(0);

    cache.close();
  });

  it('purgeExpired returns 0 when no events to delete', () => {
    const cache = UsageCache.open(cachePath);
    const deleted = cache.purgeExpired();
    expect(deleted).toBe(0);
    cache.close();
  });

  it('uses USAGE_RETENTION_DAYS constant', () => {
    expect(USAGE_RETENTION_DAYS).toBeGreaterThan(0);
    expect(USAGE_RETENTION_DAYS).toBeLessThanOrEqual(90);
  });
});
