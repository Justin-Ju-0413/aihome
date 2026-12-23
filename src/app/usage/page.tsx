'use client';

import useSWR from 'swr';
import { UsageInsights,type Insights } from '@/components/usage/Insights';
import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/lib/i18n';
import { OverviewCards } from '@/components/usage/OverviewCards';
import { UsageFilters } from '@/components/usage/UsageFilters';
import { KLineChart } from '@/components/usage/KLineChart';
import { StatCharts } from '@/components/usage/StatCharts';
import { UsageTable } from '@/components/usage/UsageTable';
import type { Totals, UsageRange, KlineBucket, TableRow } from '@/lib/usage/aggregate';

interface EventsResponse {
  analysis: Insights;
  stale?:boolean;
  totals: Totals;
  kline: KlineBucket[];
  stats: { byDay: Array<{ day: string; cost: number; tokens: number; count: number }>; bySource: Array<{ source: string; cost: number; tokens: number; count: number }>; topModels: Array<{ model: string; cost: number; tokens: number; count: number }> };
  table: TableRow[];
  sourceStatus: Array<{ id: string; label: string; status: string; message?: string; eventCount?: number }>;
  unknownPricingModels?: string[];
}

async function fetchEvents(source: string, range: UsageRange, dimension: string, loadFailedMsg: string): Promise<EventsResponse> {
  const res = await fetch(`/api/usage/events?source=${source}&range=${range}&dimension=${dimension}`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? loadFailedMsg);
  return {...json,stale:res.headers.get('x-stale')==='true'};
}

export default function UsagePage() {
  const { t } = useI18n();
  const [source, setSource] = useState('all');
  const [range, setRange] = useState<UsageRange>('24h');
  const [dimension, setDimension] = useState<'cost' | 'tokens'>('cost');
  const [rescanning,setRescanning]=useState(false);
  const {data,error,isLoading:loading,mutate:load}=useSWR(['usage-events',source,range,dimension],
    ()=>fetchEvents(source,range,dimension,t('usage.loadFailed')),
    {refreshInterval:latest=>latest?.stale?2500:60000,keepPreviousData:true,errorRetryCount:2});
  useEffect(()=>{
    const selected=new URLSearchParams(location.search).get('source');
    if(selected)queueMicrotask(()=>setSource(selected));
  },[]);
  const rescan = useCallback(async () => {
    setRescanning(true);
    try {
      const res = await fetch('/api/usage/rescan', { method: 'POST', body: JSON.stringify({}) });
      if (!res.ok) throw new Error(t('usage.rescanFailed'));
      toast.success(t('usage.refreshed'));
      await load();
    } catch {
      toast.error(t('usage.rescanFailed'));
    } finally {
      setRescanning(false);
    }
  }, [load, t]);

  return (
    <main data-testid="usage-page" className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-heading">{t('usage.pageTitle')}</h1>
        </div>
      </header>
      <UsageFilters
        source={source}
        range={range}
        onSourceChange={setSource}
        onRangeChange={setRange}
        onRescan={rescan}
        rescanning={rescanning}
      />
      {error && (
        <button className="center-button mb-4" onClick={() => void load()}>
          {t('usage.loadFailed')} ↻
        </button>
      )}
      {loading && !data ? (
        <p className="text-sm text-secondary">{t('usage.loading')}</p>
      ) : data ? (
        <>
          <div data-testid="usage-source-status" className="mb-5 flex flex-wrap gap-2">
            {data.sourceStatus.map((s) => (
              <span
                key={s.id}
                data-testid={`usage-status-${s.id}`}
                title={s.message ?? ''}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${
                  s.status === 'ready'
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : s.status === 'unavailable'
                      ? 'border-card-border bg-card text-muted'
                      : 'border-accent/40 bg-accent/10 text-accent'
                }`}
              >
                {s.label} · {s.status}
              </span>
            ))}
          </div>
          <OverviewCards totals={data.totals} />
          {data.analysis && <UsageInsights info={data.analysis} reload={() => void load()} />}
          <div data-testid="usage-kline" className="panel mb-6 p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-heading text-lg font-bold tracking-tight text-heading">{t('usage.kline')}</h2>
              <button
                data-testid="usage-dimension"
                onClick={() => setDimension((d) => (d === 'cost' ? 'tokens' : 'cost'))}
                className="btn btn-ghost px-2.5 py-1 text-xs"
              >
                {dimension === 'cost' ? t('usage.amount') : t('usage.tokens')}
              </button>
            </div>
            <KLineChart buckets={data.kline} dimension={dimension} />
          </div>
          <div className="mb-6">
            <StatCharts stats={data.stats} />
          </div>
          <UsageTable rows={data.table} unknownPricingModels={data.unknownPricingModels ?? []} />
        </>
      ) : null}
    </main>
  );
}
