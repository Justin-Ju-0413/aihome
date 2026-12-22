'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Bot, Sparkles, Search, Grid, List, RefreshCw } from 'lucide-react';
import { useAppStore } from '@/stores/app-store';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';

export default function AgentsPage() {
  const { t } = useI18n();
  const { agents, setAgents, setIsScanning, isScanning } = useAppStore();
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [fullText, setFullText] = useState(false);
  const [fullTextResults, setFullTextResults] = useState<typeof agents | null>(null);

  const loadAgents = useCallback(async () => {
    try {
      setIsScanning(true);
      const res = await fetch('/api/agents');
      const data = await res.json();
      setAgents(data);
    } catch {
      toast.error(t('agents.page.loadFailed'));
    } finally {
      setIsScanning(false);
    }
  }, [setAgents, setIsScanning, t]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  // 全文模式：服务端按 markdown 正文匹配（debounce 300ms），结果只影响本页
  useEffect(() => {
    if (!fullText) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 全文模式切换重置
      setFullTextResults(null);
      return;
    }
    const q = search.trim();
    if (!q) {
      setFullTextResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/agents?q=${encodeURIComponent(q)}&full=1`);
        const data = await res.json();
        setFullTextResults(data);
      } catch {
        setFullTextResults(null);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [search, fullText]);

  // 全文模式直接用服务端结果（避免本地 name/desc 二次过滤误删正文命中项）
  const filteredAgents = fullText && fullTextResults !== null
    ? fullTextResults
    : agents.filter(a =>
        !search || a.name.toLowerCase().includes(search.toLowerCase()) ||
        a.description.toLowerCase().includes(search.toLowerCase())
      );

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-divider bg-card px-6 py-5">
        <div className="min-w-0">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-heading">{t('agents.page.title')}</h1>
          <p className="mt-1 text-sm text-muted">{t('agents.page.found', { count: agents.length })}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              placeholder={t('agents.page.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="field w-56 py-1.5 pl-8 pr-3 text-sm placeholder:text-muted"
            />
          </div>
          <label className="flex h-8 cursor-pointer select-none items-center gap-1.5 rounded-[6px] border border-card-border px-2.5 text-sm text-text-body transition-colors hover:border-primary">
            <input
              type="checkbox"
              checked={fullText}
              onChange={(e) => setFullText(e.target.checked)}
              data-testid="agents-fulltext"
              className="accent-primary"
            />
            {t('agents.page.fullText')}
          </label>
          <div className="flex h-8 items-center rounded-[6px] border border-card-border p-0.5" data-testid="agents-view-toggle">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-[4px] transition-colors',
                viewMode === 'grid' ? 'bg-primary/10 text-primary' : 'text-muted hover:text-text-body'
              )}
            >
              <Grid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-[4px] transition-colors',
                viewMode === 'list' ? 'bg-primary/10 text-primary' : 'text-muted hover:text-text-body'
              )}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={loadAgents}
            disabled={isScanning}
            className="btn btn-ghost h-8 w-8 p-0"
          >
            <RefreshCw className={cn('h-4 w-4', isScanning && 'animate-spin')} />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-auto px-6 py-5">
        {viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredAgents.map(agent => (
              <Link
                key={agent.id}
                href={`/agents/${agent.id}`}
                className="panel group flex flex-col p-5 transition-colors hover:border-primary"
              >
                <div className="mb-3 flex items-center gap-2">
                  <span className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
                    agent.type === 'skill' ? 'bg-secondary/15 text-primary' : 'bg-primary/10 text-primary'
                  )}>
                    {agent.type === 'skill' ? <Sparkles className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
                    {agent.type}
                  </span>
                  <span className="text-xs text-muted">•</span>
                  <span className="data text-xs text-muted">{agent.status}</span>
                </div>
                <h3 className="mb-1 font-heading font-semibold text-heading transition-colors group-hover:text-primary">{agent.name}</h3>
                <p className="line-clamp-2 flex-1 text-sm text-text-body">{agent.description}</p>
                <div className="mt-4 border-t border-divider pt-3 text-xs text-muted">
                  {t('agents.page.filesDir', { count: agent.associatedFiles.total, dir: agent.dirPath.split('/').pop() || '' })}
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="panel overflow-hidden">
            <table className="w-full">
              <thead className="border-b border-card-border bg-primary/5">
                <tr>
                  <th className="px-4 py-2.5 text-left text-xs font-medium text-muted">{t('common.name')}</th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium text-muted">{t('board.list.type')}</th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium text-muted">{t('common.description')}</th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium text-muted">{t('common.files')}</th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium text-muted">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {filteredAgents.map(agent => (
                  <tr key={agent.id} className="transition-colors hover:bg-primary/5">
                    <td className="px-4 py-3">
                      <Link href={`/agents/${agent.id}`} className="font-medium text-heading hover:text-primary">
                        {agent.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn(
                        'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
                        agent.type === 'skill' ? 'bg-secondary/15 text-primary' : 'bg-primary/10 text-primary'
                      )}>
                        {agent.type}
                      </span>
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-sm text-text-body">{agent.description}</td>
                    <td className="data px-4 py-3 text-sm text-muted">{agent.associatedFiles.total}</td>
                    <td className="px-4 py-3">
                      <Link href={`/agents/${agent.id}`} className="text-sm text-primary hover:text-accent">
                        {t('common.edit')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filteredAgents.length === 0 && (
          <div className="panel-inset mt-4 flex flex-col items-center justify-center px-6 py-12 text-center">
            <Bot className="mb-3 h-8 w-8 text-muted" />
            <p className="text-sm text-text-body">{t('agents.page.noResults')}</p>
            <p className="mt-1 text-sm text-muted">{t('agents.page.emptyHint')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
