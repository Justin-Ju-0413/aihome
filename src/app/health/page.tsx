'use client';

import { useCallback, useEffect, useState } from 'react';
import { HeartPulse, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { LocalDiagnostics } from '@/components/settings/LocalDiagnostics';
import { useI18n } from '@/lib/i18n';
import type { HealthIssue } from '@/lib/health';

export default function HealthPage() {
  const { t } = useI18n();
  const [issues, setIssues] = useState<HealthIssue[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const res = await fetch('/api/health/workspace');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setIssues(data.issues ?? []);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 挂载时拉取健康状态
    load();
  }, [load]);

  const healthy = issues !== null && issues.length === 0;

  return (
    <div className="mx-auto max-w-5xl p-6">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 font-heading text-2xl font-bold tracking-tight text-heading">
            <HeartPulse className="h-5 w-5 text-primary" /> {t('health.title')}
          </h1>
          <p className="mt-1 text-sm text-muted">{t('health.subtitle')}</p>
        </div>
        <button
          onClick={load}
          data-testid="health-refresh"
          className="btn btn-ghost px-3 py-1.5 text-sm"
        >
          <RefreshCw className="h-4 w-4" />
          {t('health.recheck')}
        </button>
      </header>

      {healthy && (
        <div className="panel mb-4 flex items-center gap-2 p-4 text-sm text-primary" data-testid="health-ok">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {t('health.allGood')}
        </div>
      )}

      {error && <div className="panel border-l-2 border-l-accent p-4 text-sm text-accent">{t('health.fetchFailed')}</div>}

      {issues !== null && issues.length > 0 && (
        <ul data-testid="health-issues" className="space-y-3">
          {issues.map((i, idx) => (
            <li key={idx} className="panel border-l-2 border-l-accent p-4 text-sm">
              <span className="flex items-center gap-1.5 font-medium text-heading">
                <AlertTriangle className="h-4 w-4 shrink-0 text-accent" />
                {i.type === 'unreadable_path' ? t('health.unreadablePath') : i.type === 'scan_error' ? t('health.scanError') : t('health.duplicateAgent')}
              </span>
              <span className="mt-1.5 block break-all font-mono text-xs text-muted">{i.detail}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8"><LocalDiagnostics/></div>
    </div>
  );
}
