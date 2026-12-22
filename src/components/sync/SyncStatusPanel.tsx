'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { RefreshCw, Upload, Download } from 'lucide-react';
import type { SyncState } from '@/lib/sync/engine';
import { useI18n } from '@/lib/i18n';

interface Props {
  state: SyncState;
  onChanged: () => void;
}

export function SyncStatusPanel({ state, onChanged }: Props) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [dryRun, setDryRun] = useState(false);

  const run = async (kind: 'collect' | 'push') => {
    setBusy(true);
    try {
      const res = await fetch(`/api/sync/${kind}?dryRun=${dryRun}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? t('sync.runFailed', { kind }));
        return;
      }
      if (kind === 'collect') {
        const s = data.stats;
        toast.info(`${t('sync.collectResult', { newCount: s.new, updated: s.updated, conflict: s.conflict, skipped: s.skipped })}${dryRun ? t('sync.dryRunSuffix') : ''}`);
      } else {
        toast.info(`${t('sync.pushResult', { updated: data.stats.updated, skipped: data.stats.skipped })}${dryRun ? t('sync.dryRunSuffix') : ''}`);
      }
      if (!dryRun) onChanged();
    } catch {
      toast.error(t('sync.runFailed', { kind }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-8">
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-heading text-lg font-bold tracking-tight text-heading">{t('sync.centerRepo')}</h2>
        <span className="data text-sm text-muted">{t('sync.summarySkills', { n: state.summary.total_skills })}</span>
        <span className={`data text-sm ${state.summary.conflict_count > 0 ? 'text-accent' : 'text-muted'}`}>{t('sync.summaryConflicts', { n: state.summary.conflict_count })}</span>
        <span className="data text-sm text-muted">{t('sync.summaryEndpoints', { n: state.summary.endpoint_count })}</span>
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Object.entries(state.endpoints).map(([name, ep]) => (
          <div key={name} className="panel p-4">
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="data text-sm font-medium text-heading">{name}</span>
              <span className={`rounded-full border px-2 py-0.5 text-xs ${ep.exists ? 'border-primary/30 bg-primary/10 text-primary' : 'border-accent/30 bg-accent/10 text-accent'}`}>
                {ep.exists ? t('common.online') : t('sync.pathMissing')}
              </span>
            </div>
            <p className="data mb-2 truncate text-xs text-muted" title={ep.path}>{ep.path}</p>
            <p className="data text-xs text-text-body">
              {t('sync.endpointStats', { count: ep.count, missing: ep.diff.missing, different: ep.diff.different, extra: ep.diff.extra })}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => run('collect')}
          disabled={busy}
          className="btn btn-primary"
        >
          <Download className="h-4 w-4" /> collect
        </button>
        <button
          onClick={() => run('push')}
          disabled={busy}
          className="btn btn-primary"
        >
          <Upload className="h-4 w-4" /> push
        </button>
        <label className="flex items-center gap-2 text-sm text-text-body">
          <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} className="accent-primary" />
          dry-run
        </label>
        <button onClick={onChanged} disabled={busy} className="btn btn-ghost">
          <RefreshCw className="h-4 w-4" /> {t('common.refresh')}
        </button>
      </div>
    </section>
  );
}
