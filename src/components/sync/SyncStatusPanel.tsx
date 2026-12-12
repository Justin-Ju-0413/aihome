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
  const { t,lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const [plan,setPlan]=useState<{kind:'collect'|'push';revision:string;actions:{message:string}[];warnings:string[]}|null>(null);

  const run = async (kind: 'collect' | 'push',dryRun=true) => {
    setBusy(true);
    if(dryRun)setPlan(null);
    try {
      const res = await fetch(`/api/sync/${kind}?dryRun=${dryRun}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({revision:dryRun?undefined:plan?.revision}),
      });
      const data = await res.json();
      if (!res.ok) {
        setPlan(null);
        toast.error(data.error ?? t('sync.runFailed', { kind }));
        return;
      }
      if(dryRun){setPlan({...data,kind});return;}
      setPlan(null);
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
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h2 className="font-heading text-xl font-semibold">{t('sync.centerRepo')}</h2>
        <span className="text-sm text-secondary">{t('sync.summarySkills', { n: state.summary.total_skills })}</span>
        <span className="text-sm text-amber-600">{t('sync.summaryConflicts', { n: state.summary.conflict_count })}</span>
        <span className="text-sm text-secondary">{t('sync.summaryEndpoints', { n: state.summary.endpoint_count })}</span>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 mb-6">
        {Object.entries(state.endpoints).map(([name, ep]) => (
          <div key={name} className="border border-divider rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="font-medium">{name}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${ep.exists ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                {ep.exists ? t('common.online') : t('sync.pathMissing')}
              </span>
            </div>
            <p className="text-xs text-secondary truncate mb-2" title={ep.path}>{ep.path}</p>
            <p className="text-sm">
              {t('sync.endpointStats', { count: ep.count, missing: ep.diff.missing, different: ep.diff.different, extra: ep.diff.extra })}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => run('collect')}
          disabled={busy}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg disabled:opacity-50"
        >
          <Download size={16} /> collect
        </button>
        <button
          onClick={() => run('push')}
          disabled={busy}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg disabled:opacity-50"
        >
          <Upload size={16} /> push
        </button>
        {plan&&<button data-testid="confirm-sync" className="center-button" disabled={busy} onClick={()=>void run(plan.kind,false)}>{lang==='zh'?'确认执行':'Confirm changes'}</button>}
        <button onClick={onChanged} disabled={busy} className="inline-flex items-center gap-2 px-3 py-2 text-sm text-secondary hover:text-primary">
          <RefreshCw size={16} /> {t('common.refresh')}
        </button>
      </div>
      {plan&&<div className="confirmation mt-4" data-testid="sync-preview">
        <strong>{lang==='zh'?'预览变更':'Review changes'} · {plan.kind}</strong>
        {plan.actions.map((a,i)=><p className="break-all" key={i}>{a.message}</p>)}
        {plan.warnings.map((w,i)=><p className="break-all text-amber-700" key={i}>{w}</p>)}
        {!plan.actions.length&&<p>{lang==='zh'?'无变更':'No changes'}</p>}
      </div>}
    </section>
  );
}
