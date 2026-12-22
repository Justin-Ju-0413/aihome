'use client';

import dynamic from 'next/dynamic';
import { Info, Loader2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

function GraphLoading() {
  const { t } = useI18n();
  return (
    <div className="panel flex h-full min-h-[320px] items-center justify-center">
      <div className="flex items-center gap-2 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>{t('graph.page.loading')}</span>
      </div>
    </div>
  );
}

const AgentGraph = dynamic(() => import('@/components/graph/AgentGraph'), {
  ssr: false,
  loading: () => <GraphLoading />,
});

export default function GraphPage() {
  const { t } = useI18n();
  return (
    <div className="flex h-full flex-col">
      <header className="px-4 pb-4 pt-5 md:px-6 md:pt-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-heading">{t('graph.page.title')}</h1>
            <p className="mt-1 text-sm text-muted">{t('graph.page.subtitle')}</p>
          </div>

          <div className="panel flex items-center gap-2 px-3 py-2 text-xs text-muted">
            <Info className="h-4 w-4 shrink-0 text-primary" />
            <span>{t('graph.page.dragHint')}</span>
          </div>
        </div>

        {/* Legend */}
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-divider pt-3 text-xs text-muted">
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-0.5 w-6 rounded-full"
              style={{ backgroundColor: 'var(--color-primary)' }}
            />
            <span>{t('graph.page.legendCalls')}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className="w-6 border-t-[1.5px] border-dashed"
              style={{ borderColor: 'var(--color-accent)' }}
            />
            <span>{t('graph.page.legendDepends')}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-0.5 w-6 rounded-full"
              style={{ backgroundColor: 'var(--color-secondary)' }}
            />
            <span>{t('graph.page.legendExtends')}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className="w-6 border-t border-dotted"
              style={{ borderColor: 'var(--color-text-muted)' }}
            />
            <span>{t('graph.page.legendReferences')}</span>
          </div>

          <span aria-hidden className="hidden h-3.5 w-px bg-divider sm:block" />

          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-3 w-3 rounded-[3px] border-2 border-primary"
              style={{ backgroundColor: 'color-mix(in srgb, var(--color-primary) 14%, transparent)' }}
            />
            <span>{t('graph.page.legendAgent')}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-3 w-3 rounded-[3px] border-2 border-accent"
              style={{ backgroundColor: 'color-mix(in srgb, var(--color-accent) 14%, transparent)' }}
            />
            <span>{t('graph.page.legendSkill')}</span>
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 px-4 pb-4 md:px-6 md:pb-6">
        <AgentGraph />
      </div>
    </div>
  );
}
