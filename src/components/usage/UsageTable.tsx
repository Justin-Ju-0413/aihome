'use client';

import { Fragment, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import type { TableRow } from '@/lib/usage/aggregate';

function costColor(v: number): string {
  if (v >= 50) return 'text-accent font-medium';
  if (v >= 20) return 'text-accent/80';
  return 'text-primary';
}

export function UsageTable({ rows, unknownPricingModels = [] }: { rows: TableRow[]; unknownPricingModels?: string[] }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggle = (source: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(source)) next.delete(source);
      else next.add(source);
      return next;
    });
  };

  if (rows.length === 0) {
    return (
      <section data-testid="usage-table" className="panel p-8 text-center">
        <p className="text-sm text-muted">
          {t('usage.emptyText')}
        </p>
      </section>
    );
  }

  return (
    <section data-testid="usage-table" className="panel overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-divider text-left">
            <th className="kicker px-4 py-3 font-normal">{t('usage.tableAgent')}</th>
            <th className="kicker px-4 py-3 text-right font-normal">{t('usage.table24hTokens')}</th>
            <th className="kicker px-4 py-3 text-right font-normal">{t('usage.table24hCost')}</th>
            <th className="kicker px-4 py-3 text-right font-normal">{t('usage.tableMonthTokens')}</th>
            <th className="kicker px-4 py-3 text-right font-normal">{t('usage.tableMonthCost')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const open = expanded.has(row.source);
            return (
              <Fragment key={row.source}>
                <tr className="cursor-pointer border-b border-divider transition-colors hover:bg-primary/5" onClick={() => toggle(row.source)} tabIndex={0} aria-expanded={open} role="button" onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(row.source); } }}>
                  <td className="px-4 py-3 font-medium text-heading">
                    <span className="data mr-1 text-muted">{open ? '▾' : '▸'}</span>
                    {row.source}
                  </td>
                  <td className="data px-4 py-3 text-right text-muted">{row.tokens24h.toLocaleString()}</td>
                  <td className={`data px-4 py-3 text-right ${costColor(row.cost24h)}`}>${row.cost24h.toFixed(2)}</td>
                  <td className="data px-4 py-3 text-right text-muted">{row.tokensMonth.toLocaleString()}</td>
                  <td className={`data px-4 py-3 text-right ${costColor(row.costMonth)}`}>${row.costMonth.toFixed(2)}</td>
                </tr>
                {open &&
                  row.models.map((m) => (
                    <tr key={`${row.source}-${m.model}`} className="border-b border-divider bg-divider/30 text-xs">
                      <td className="px-8 py-2 text-muted">
                        <span className="data">{m.model}</span>
                        {unknownPricingModels.includes(m.model) && (
                          <span className="ml-2 inline-flex items-center rounded border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-[10px] font-medium text-accent" data-testid="unknown-pricing-badge">
                            {t('usage.unknownPricing')}
                          </span>
                        )}
                      </td>
                      <td className="data px-4 py-2 text-right text-muted">{m.tokens24h.toLocaleString()}</td>
                      <td className={`data px-4 py-2 text-right ${costColor(m.cost24h)}`}>${m.cost24h.toFixed(2)}</td>
                      <td className="data px-4 py-2 text-right text-muted">{m.tokensMonth.toLocaleString()}</td>
                      <td className={`data px-4 py-2 text-right ${costColor(m.costMonth)}`}>${m.costMonth.toFixed(2)}</td>
                    </tr>
                  ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
