'use client';

import { useState } from 'react';
import { Check, ChevronDown, Files, RotateCcw, Trash2 } from 'lucide-react';
import useSWR from 'swr';
import { toast } from 'sonner';
import { ConsoleError, fvApi, type PreviewChange } from '@/lib/fv/api';
import { useI18n } from '@/lib/i18n';
import { useConsoleStore } from '@/stores/console-store';
import { cn } from '@/lib/utils';

function lineCounts(patch: string) {
  let plus = 0;
  let minus = 0;
  const hunk = patch.indexOf('@@ ');
  if (hunk >= 0) for (const line of patch.slice(hunk).split('\n')) {
    if (line.startsWith('+')) plus++;
    if (line.startsWith('-')) minus++;
  }
  return { plus, minus };
}

function Patch({ patch }: { patch: string }) {
  const offset = patch.indexOf('@@ ');
  if (offset < 0) return null;
  return (
    <pre className="max-h-72 overflow-auto border-y border-card-border py-1 font-mono text-xs leading-5" dir="ltr">
      <code className="block min-w-max">{patch.slice(offset).trimEnd().split('\n').map((line, i) => (
        <span key={i} className={cn('block px-4', line.startsWith('+') ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
          : line.startsWith('-') ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : line.startsWith('@@') ? 'bg-primary/5 text-text-body' : 'text-text-body')}>
          {line || ' '}
        </span>
      ))}</code>
    </pre>
  );
}

export function ChangeReview({ runId }: { runId: string }) {
  const { t } = useI18n();
  const { data, error, mutate } = useSWR(['console-changes', runId], () => fvApi.changes(runId), { shouldRetryOnError: false });
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState<number | null>(null);
  if (error) return <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{t('console.previewError')}</p>;
  if (!data || data.mode !== 'preview') return null;
  const changes = data.changes;
  const totals = changes.reduce((sum, change) => {
    const count = lineCounts(change.patch);
    return { plus: sum.plus + count.plus, minus: sum.minus + count.minus };
  }, { plus: 0, minus: 0 });
  const pending = changes.some(c => c.state === 'pending' || c.state === 'blocked');

  async function update(change?: PreviewChange) {
    const restore = change?.state === 'applied';
    const message = !change ? t('console.discardWarning') : restore ? t('console.confirmRestore') :
      t('console.confirmApply', { path: change.path });
    if (!window.confirm(message)) return;
    setBusy(true);
    setConflict(null);
    try {
      if (!change) await fvApi.discard(runId);
      else if (restore && change.diffId) await fvApi.rollback(change.diffId);
      else if (change.state === 'pending') await fvApi.applyChange(runId, change.id);
      await mutate();
      const store = useConsoleStore.getState();
      void store.loadTree();
      void store.loadAgents();
      void store.loadHistory();
    } catch (err) {
      if (change && err instanceof ConsoleError && err.status === 409) setConflict(change.id);
      else toast.error((err as Error).message);
      void mutate();
    } finally { setBusy(false); }
  }

  return <section data-testid="change-review" className="space-y-3 rounded-xl border border-card-border bg-[var(--color-card-bg)] p-3 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-heading">
        <Files className="size-4 text-primary" />{t('console.review')}
        <span className="text-xs font-normal text-text-body">{t('console.filesCount', { count: changes.length })}</span>
        <span className="font-mono text-xs text-emerald-800 dark:text-emerald-300">+{totals.plus}</span>
        <span className="font-mono text-xs text-rose-700 dark:text-rose-300">−{totals.minus}</span>
      </h3>
      {pending && <button className="inline-flex items-center gap-1.5 text-xs text-text-body hover:text-rose-700 dark:text-rose-300 disabled:opacity-40"
        data-testid="discard-changes" disabled={busy} onClick={() => void update()}><Trash2 className="size-3.5" />{t('console.discardPending')}</button>}
    </div>
    <p className="text-xs break-all text-text-body">{data.root}</p>
    {!changes.length && <p className="text-sm text-text-body">{t('console.previewEmpty')}</p>}
    {changes.map((c, index) => (
      <details key={c.id} open={index === 0 || conflict === c.id} data-testid="change-item"
        className="group overflow-hidden rounded-lg border border-card-border bg-[var(--color-code-bg)]">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 p-3 text-xs">
          <ChevronDown className="size-4 shrink-0 -rotate-90 text-text-body group-open:rotate-0" />
          <b className="min-w-0 flex-1 break-all font-mono text-heading">{c.path}</b>
          <span className="text-text-body">{c.kind === 'modified' ? t('console.editedFile') : t(`console.${c.kind}` as const)}</span>
          {c.state !== 'blocked' && <span className={cn('rounded px-2 py-0.5', c.state === 'pending'
            ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800')}>
            {c.state === 'pending' ? t('console.pendingReview') : t(`console.${c.state}` as const)}
          </span>}
        </summary>
        {c.patch && <Patch patch={c.patch} />}
        {conflict === c.id && <p role="alert" className="p-3 text-xs text-rose-700 dark:text-rose-300">{t('console.conflict')}</p>}
        {(c.state === 'pending' || c.state === 'applied') && <div className="flex justify-end p-2">
          <button disabled={busy} data-testid={c.state === 'pending' ? 'apply-file' : 'restore-file'}
            onClick={() => void update(c)} className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-40',
              c.state === 'pending' ? 'bg-primary text-white' : 'text-primary hover:bg-primary/5')}>
            {c.state === 'pending' ? <><Check className="size-4" />{t('console.applyOne')}</> : <><RotateCcw className="size-4" />{t('console.rollback')}</>}
          </button>
        </div>}
      </details>
    ))}
  </section>;
}
