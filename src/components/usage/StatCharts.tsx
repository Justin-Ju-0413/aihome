'use client';

import { useI18n } from '@/lib/i18n';

interface Stats {
  byDay: Array<{ day: string; cost: number; tokens: number; count: number }>;
  bySource: Array<{ source: string; cost: number; tokens: number; count: number }>;
  topModels: Array<{ model: string; cost: number; tokens: number; count: number }>;
}

export function StatCharts({ stats }: { stats: Stats }) {
  const { t } = useI18n();
  const noData = t('common.noData');
  const maxDay = Math.max(1, ...stats.byDay.map((d) => d.cost));
  const totalCost = Math.max(1e-9, stats.bySource.reduce((s, x) => s + x.cost, 0));
  return (
    <div data-testid="usage-stats" className="grid gap-4 md:grid-cols-3">
      <div className="panel p-4">
        <h3 className="font-heading mb-3 text-sm font-semibold text-heading">{t('usage.dailySpend')}</h3>
        {stats.byDay.length === 0 ? (
          <p className="text-xs text-muted">{noData}</p>
        ) : (
          <div className="flex h-32 items-end gap-1">
            {stats.byDay.map((d) => (
              <div
                key={d.day}
                title={`${d.day} · $${d.cost.toFixed(4)} · ${d.count} req`}
                className="flex-1 rounded-t-sm bg-primary/60 transition-colors hover:bg-primary"
                style={{ height: `${Math.max((d.cost / maxDay) * 100, 2)}%` }}
              />
            ))}
          </div>
        )}
      </div>
      <div className="panel p-4">
        <h3 className="font-heading mb-3 text-sm font-semibold text-heading">{t('usage.bySource')}</h3>
        {stats.bySource.length === 0 ? (
          <p className="text-xs text-muted">{noData}</p>
        ) : (
          stats.bySource.map((s) => {
            const pct = (s.cost / totalCost) * 100;
            return (
              <div key={s.source} className="mb-2.5">
                <div className="mb-1 flex justify-between gap-2 text-xs text-muted">
                  <span className="truncate">{s.source}</span>
                  <span className="data text-text-body">${s.cost.toFixed(4)} · {pct.toFixed(1)}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-divider">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })
        )}
      </div>
      <div className="panel p-4">
        <h3 className="font-heading mb-3 text-sm font-semibold text-heading">{t('usage.topModels')}</h3>
        {stats.topModels.length === 0 ? (
          <p className="text-xs text-muted">{noData}</p>
        ) : (
          <ol className="space-y-1.5">
            {stats.topModels.map((m, i) => (
              <li key={m.model} className="flex items-baseline justify-between gap-2 text-xs">
                <span className="truncate text-text-body">
                  <span className="data mr-1.5 text-muted">{i + 1}.</span>
                  {m.model}
                </span>
                <span className="data shrink-0 text-heading">${m.cost.toFixed(4)} · {m.count}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
