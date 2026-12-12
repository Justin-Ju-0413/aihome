'use client';

import { useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { ChangeReview } from './ChangeReview';
import { Wand2, Play, Square, Loader2, Files } from 'lucide-react';
import { toast } from 'sonner';
import { useConsoleStore } from '@/stores/console-store';
import { fvApi } from '@/lib/fv/api';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';

const QUICK_TASKS: Array<{ labelKey: DictKey; taskKey: DictKey }> = [
  { labelKey: 'console.quickReviewCode', taskKey: 'console.quickReviewCodeTask' },
  { labelKey: 'console.quickImplementFeature', taskKey: 'console.quickImplementFeatureTask' },
  { labelKey: 'console.quickDebugFix', taskKey: 'console.quickDebugFixTask' },
  { labelKey: 'console.quickAddDocs', taskKey: 'console.quickAddDocsTask' },
  { labelKey: 'console.quickWriteTests', taskKey: 'console.quickWriteTestsTask' },
  { labelKey: 'console.quickRefactor', taskKey: 'console.quickRefactorTask' },
];

interface ExplainResult {
  task: string;
  taskType: string;
  taskSize: string;
  selectedProvider: string;
  selectedProviderName: string;
  selectedModel: string;
  fallbackChain: string[];
  reasons: string[];
  allScores: Array<{ provider: string; name: string; modifier: number; costPenalty: number; speedPenalty: number; historyBias: number }>;
}

interface CompositeResult {
  composite: boolean;
  parts: Array<{ task: string; type: string; provider: string; model: string; taskLabel: string; taskIcon: string }>;
}

const RUN_STATUS: Record<string, DictKey> = {
  running: 'console.runRunning',
  completed: 'console.runCompleted',
  stopped: 'console.runStopped',
  error: 'console.runFailed',
  unconfirmed: 'console.runUnconfirmed',
};

function RunOutputPanel({ runId, status, desktop, onStatus, onAbort }: {
  runId: string;
  status: string;
  desktop: boolean;
  onStatus: (status: string) => void;
  onAbort: () => void;
}) {
  const [lines, setLines] = useState<string[]>([]);
  const [measurement,setMeasurement]=useState('');
  const [reply, setReply] = useState('');
  const cursorRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const { t } = useI18n();

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const { lines: newLines, cursor, status, reply, stopping, requested, confirmed, tokens } = await fvApi.runOutput(runId, cursorRef.current);
        if (disposed) return;
        cursorRef.current = cursor;
        if (reply) setReply(reply);
        if(requested||confirmed||tokens!=null)setMeasurement(t('console.requested')+' '+(requested||'—')+' · '+t('console.confirmed')+' '+(confirmed||'—')+(tokens==null?'':' · '+tokens.toLocaleString()+' Tokens'));
        if (newLines.length > 0) {
          setLines((prev) => [...prev, ...newLines].slice(-500));
        }
        onStatus(status ?? 'unconfirmed');
        if (status !== 'running' && !stopping) return;
      } catch {
        // Retry after the server becomes reachable again.
      }
      if (!disposed) timer = setTimeout(poll, 1200);
    }
    void poll();
    return () => { disposed = true; clearTimeout(timer); };
  }, [runId, onStatus, t]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'nearest' });
  }, [lines]);

  return (
    <div className="mt-4 border border-card-border rounded-lg overflow-hidden glass-panel">
      <div className="flex items-center justify-between px-3 py-2 bg-primary/5 border-b border-card-border">
        <span className="text-xs font-medium text-heading">{t('console.realTimeOutput', { id: runId.slice(0, 8) })}</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-text-body" role="status" data-testid="console-run-status">
            {t(desktop && status === 'completed' ? 'console.workBuddyReply' : RUN_STATUS[status] ?? 'console.runUnconfirmed')}
          </span>
          {!desktop && status === 'running' && (
            <button onClick={onAbort} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 text-rose-600 text-xs hover:bg-rose-100">
              <Square className="w-3 h-3" /> {t('common.terminate')}
            </button>
          )}
        </div>
      </div>
      {measurement&&<div className="p-3 text-xs text-muted">{measurement}</div>}
      {reply && <div className="whitespace-pre-wrap break-words p-4 text-sm leading-6" data-testid="console-reply">{reply}</div>}
      <details open={!reply} className="border-t border-card-border px-3 py-2">
        <summary className="cursor-pointer text-xs text-text-body">{t('console.rawLog')}</summary>
      <pre className="text-xs p-3 overflow-auto max-h-96 whitespace-pre-wrap text-text-body font-mono">
        {lines.length === 0 ? t('console.waitingOutput') : lines.join('\n')}
      </pre>
      </details>
      <div ref={bottomRef} />
    </div>
  );
}

export function MatchTab() {
  const matchHistory = useConsoleStore((s) => s.matchHistory);
  const loadMatch = useConsoleStore((s) => s.loadMatch);
  const treeRoot = useConsoleStore((s) => s.treeRoot);
  const selectedFile = useConsoleStore(s => s.selectedFile);
  const roots = useConsoleStore(s => s.treeRoots);
  const loadTree = useConsoleStore(s => s.loadTree);
  const treeError = useConsoleStore(s => s.treeError);
  const [task, setTask] = useState('');
  const [provider, setProvider] = useState<string | null>(null);
  const [model, setModel] = useState('');
  const [account,setAccount]=useState('local');
  const [target, setTarget] = useState('');
  const [skill, setSkill] = useState('');
  const cwd = treeRoot;
  const [capabilities, setCapabilities] = useState<Record<string, Record<string, unknown>> | null>(null);
  const [explain, setExplain] = useState<ExplainResult | null>(null);
  const [composite, setComposite] = useState<CompositeResult | null>(null);
  const [explainOpen, setExplainOpen] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [run, setRun] = useState<{ id: string; desktop: boolean } | null>(null);
  const openRun = (id: string, desktop: boolean) => {
    if (run?.id === id) return;
    setRun({ id, desktop });
    setRunStatus('running');
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'match');
    url.searchParams.set('run', id);
    url.searchParams.set('channel', desktop ? 'desktop' : 'cli');
    window.history.replaceState(null, '', url);
  };
  const [runStatus, setRunStatus] = useState('');
  const { t } = useI18n();
  const selected = provider ?? (capabilities?.claude ? '' : 'codex');
  const desktop = selected === 'workbuddy';
  const { data: workBuddy, error: workBuddyError, mutate: refreshWorkBuddy } = useSWR(
    desktop ? '/api/fv/workbuddy' : null, fvApi.workBuddyStatus,
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );

  useEffect(() => {
    const params = new URL(window.location.href).searchParams;
    const id = params.get('run');
    if (!id && params.get('tool')) queueMicrotask(()=>{
      setProvider(params.get('tool'));setModel(params.get('model')??'');
      setAccount(params.get('account')??'local');
    });
    if (id && /^[a-f0-9-]{36}$/i.test(id)) {
      queueMicrotask(() => {
        setRun({ id, desktop: params.get('channel') === 'desktop' });
        setRunStatus('running');
      });
    }
    void fvApi.runCapabilities().then((c) => setCapabilities(c as Record<string, Record<string, unknown>>)).catch(() => {});
  }, []);

  const analyze = async () => {
    if (!task.trim()) return toast.error(t('console.enterTaskDesc'));
    setExplaining(true);
    try {
      const [e, c] = await Promise.all([
        fvApi.runExplain({ task, provider: selected || undefined, model: model || undefined, skill: skill || undefined }),
        fvApi.runComposite({ task, provider: selected || undefined, model: model || undefined, target: target || undefined, skill: skill || undefined, cwd: cwd || undefined }),
      ]);
      setExplain(e as unknown as ExplainResult);
      setComposite(c as unknown as CompositeResult);
      setExplainOpen(true);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setExplaining(false);
    }
  };

  const execute = async (preview = false) => {
    if (!task.trim()) return toast.error(t('console.enterTaskDesc'));
    if (preview && !target.trim()) return toast.error(t('console.previewScope'));
    if (preview && !window.confirm(t('console.previewSafety', { path: cwd + ' · ' + target.trim() }))) return;
    setSubmitting(true);
    try {
      const result = await fvApi.run(desktop ? { task, provider: selected } : {
        task,
        provider: selected || undefined,
        account: account==='local'?undefined:account,
        model: model || undefined,
        target: target || undefined,
        skill: skill || undefined,
        cwd,
        mode: selected === 'codex' ? (preview ? 'preview' : 'read-only') : undefined,
      });
      if (result.error) {
        toast.error(result.message || result.error);
        return;
      }
      openRun(result.runId, desktop);
      setAccount('local');
      toast.success(t('console.dispatched', { provider: String(result.providerName), model: result.model ? '/' + result.model : '' }));
      void loadMatch();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const abort = async () => {
    if (!run) return;
    try {
      const { ok } = await fvApi.runAbort(run.id);
      if (!ok) return;
      toast.success(t('console.terminated'));
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const providerEntries = capabilities ? Object.entries(capabilities) : [];
  const selProvider = selected || explain?.selectedProvider || '';
  const workBuddyStatus: Record<string, DictKey> = {
    online: 'console.workBuddyOnline', offline: 'console.workBuddyOffline',
    authorization_required: 'console.workBuddyAuthRequired', unconfigured: 'console.workBuddyUnconfigured',
    unavailable: 'console.workBuddyUnavailable',
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-3 p-3 sm:p-6" data-testid="match-tab">
      {/* 快捷任务 */}
      <div className="flex flex-wrap gap-2">
        {QUICK_TASKS.map((q) => (
          <button
            key={q.labelKey}
            onClick={() => setTask(t(q.taskKey))}
            className="px-3 py-1.5 rounded-full text-xs border border-card-border text-text-body hover:bg-primary/5 hover:text-primary"
          >
            {t(q.labelKey)}
          </button>
        ))}
      </div>

      {!desktop && <div className="space-y-2">
        <label className="block text-xs font-medium text-text-body">{t('console.chooseWorkspace')}
          <select className="glass-input mt-1 block w-full rounded-md border border-card-border p-2 text-sm text-heading"
            value={cwd} onChange={e => { setTarget(''); void loadTree(e.target.value); }} data-testid="task-workspace">
            {roots.map(path => <option value={path} key={path}>{path}</option>)}
          </select>
        </label>
        <p className="text-xs text-text-body" role="status">{treeError || (selected === 'codex' ? t('console.readOnlyHint') : t('console.externalHint'))}</p>
      </div>}
      <textarea
        value={task}
        onChange={(e) => setTask(e.target.value)}
        rows={4}
        placeholder={t('console.taskPlaceholder')}
        className="w-full px-3 py-2 border border-card-border rounded-lg glass-input text-sm text-text-body focus:outline-none focus:ring-2 focus:ring-accent"
        data-testid="match-task"
      />

      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_2fr] [&>*]:min-w-0">
        <select aria-label={t('console.provider')} data-testid="console-provider" value={selected} onChange={(e) => { setProvider(e.target.value);setAccount('local'); setExplainOpen(false); }} className="px-2 py-1.5 border border-card-border rounded text-xs text-text-body glass-input">
          {capabilities?.claude && <option value="">{t('console.autoDispatch')}</option>}
          {providerEntries.length === 0 && <option value="codex">Codex</option>}
          {providerEntries.map(([id, profile]) => <option value={id} key={id}>{String(profile.name)}{id === 'workbuddy' ? ' ' + t('console.workBuddyDesktop') : ''}</option>)}
        </select>
        {!desktop && <><input value={model} onChange={(e) => setModel(e.target.value)} placeholder={t('console.modelPlaceholder')} className="px-2 py-1.5 border border-card-border rounded text-xs text-text-body glass-input focus:outline-none focus:ring-2 focus:ring-accent" />
        <input data-testid="task-target" value={target} onChange={(e) => setTarget(e.target.value)} placeholder={t(selected === 'codex' ? 'console.scopePlaceholder' : 'console.matchTargetPlaceholder')} className="px-2 py-1.5 border border-card-border rounded text-xs text-text-body glass-input focus:outline-none focus:ring-2 focus:ring-accent" />
        {selected === 'hermes' && <input value={skill} onChange={(e) => setSkill(e.target.value)} placeholder={t('console.skillHermes')} className="px-2 py-1.5 border border-card-border rounded text-xs text-text-body glass-input focus:outline-none focus:ring-2 focus:ring-accent" />
        }</>}
      </div>

      {selected === 'codex' && <div className="space-y-1 text-xs leading-5 text-text-body">
        <p>{t('console.previewScope')} {selectedFile && <button type="button" className="font-medium text-primary underline"
          onClick={() => setTarget(selectedFile.slice(cwd.length + 1))}>{t('console.targetSelected')}</button>}</p>
        <p>{t('console.previewNote')}</p>
      </div>}

      {account!=='local' && <button className="center-button" onClick={()=>setAccount('local')}>{t('console.taskAccount')} · {account.split(':')[0]} ×</button>}
      {desktop && (
        <div className="glass-panel border border-card-border rounded-lg p-3 space-y-2 text-sm" data-testid="workbuddy-connection">
          <p role="status">{t(workBuddyError ? 'console.workBuddyUnavailable' : workBuddy ? workBuddyStatus[workBuddy.status] : 'common.loading')}</p>
          <p className="text-xs text-text-body">{t('console.workBuddyDesktopHint')}</p>
          <div className="flex flex-wrap gap-3">
            {workBuddy?.status === 'authorization_required' && <a className="text-primary underline" href="/api/fv/workbuddy/authorize">{t('console.workBuddyAuthorize')}</a>}
            <button className="text-primary underline" onClick={() => void refreshWorkBuddy()}>{t('console.workBuddyRefresh')}</button>
            {(workBuddy?.status === 'online' || workBuddy?.status === 'offline') && (
              <button className="text-text-body underline" onClick={async () => {
                try { await fvApi.disconnectWorkBuddy(); await refreshWorkBuddy(); }
                catch (err) { toast.error((err as Error).message); }
              }}>{t('console.workBuddyDisconnect')}</button>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!desktop && !selected && <button
          onClick={() => void analyze()}
          disabled={explaining}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-card-border text-sm text-text-body hover:bg-primary/5 disabled:opacity-50"
          data-testid="match-analyze"
        >
          {explaining ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />} {t('console.scheduleAnalyze')}
        </button>}
        <button
          onClick={() => void execute()}
          disabled={submitting || (!desktop && (!cwd || !!treeError)) || runStatus === 'running' || (desktop && workBuddy?.status !== 'online')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-white text-sm hover:bg-primary/90 disabled:opacity-50"
          data-testid="match-execute"
        >
          <Play className="w-4 h-4" /> {t(desktop ? 'console.workBuddySend' : selected === 'codex' ? 'console.inspect' : 'console.runTask')}
        </button>
        {selected === 'codex' && <button
          className="inline-flex items-center gap-2 rounded-md border border-primary/40 bg-primary/5 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/10 disabled:opacity-40"
          disabled={submitting || !cwd || !!treeError || runStatus === 'running'}
          onClick={() => void execute(true)} data-testid="generate-preview">
          <Files className="size-4" />{t('console.generatePreview')}
        </button>}
      </div>

      {/* 调度分析结果 */}
      {explain && explainOpen && (
        <div className="border border-card-border rounded-lg glass-panel p-4 space-y-3" data-testid="match-explain">
          <div className="flex items-center gap-2">
            <h4 className="font-heading font-semibold text-heading text-sm">{t('console.scheduleAnalyze')}</h4>
            <span className="text-xs text-text-body">{explain.taskType} · {explain.taskSize}</span>
            <span className="ml-auto text-xs text-primary font-medium">{explain.selectedProviderName} / {explain.selectedModel || t('console.defaultModel')}</span>
          </div>
          {composite?.composite && (
            <div className="space-y-1">
              <p className="text-xs text-text-body">{t('console.compositeTask', { count: composite.parts.length })}</p>
              {composite.parts.map((p, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-text-body glass-input border border-card-border rounded px-2 py-1">
                  <span>{p.taskIcon}</span>
                  <span className="truncate">{p.task}</span>
                  <span className="ml-auto text-primary shrink-0">{p.provider}{p.model ? '/' + p.model : ''}</span>
                </div>
              ))}
            </div>
          )}
          <div className="space-y-1">
            {explain.reasons.map((r, i) => (
              <p key={i} className="text-xs text-text-body">• {r}</p>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {explain.allScores.map((s) => (
              <div key={s.provider} className="border border-card-border rounded p-2 text-center glass-panel">
                <p className="text-xs font-medium text-heading">{s.name}</p>
                <p className="text-[10px] text-text-body">×{s.modifier}{s.historyBias ? t('console.historyBias', { percent: (s.historyBias * 100).toFixed(0) }) : ''}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 实时输出 */}
      {run && <RunOutputPanel key={'log-' + run.id} runId={run.id} status={runStatus} desktop={run.desktop} onStatus={setRunStatus} onAbort={() => void abort()} />}

      {run && !run.desktop && runStatus === 'completed' && <ChangeReview key={'review-' + run.id} runId={run.id} />}

      {/* 能力对比 + 历史 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-divider">
        <div>
          <h4 className="text-xs font-medium text-text-body mb-2">{t('console.agentCapabilities')}</h4>
          <div className="space-y-2">
            {providerEntries.map(([p, prof]) => (
              <div key={p} className={cn('border rounded-lg p-3 glass-panel', selProvider === p ? 'border-primary/40' : 'border-card-border')}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-heading">{String(prof.name)}</span>
                  {p === 'codex' && <span className="text-xs text-text-body">{t('console.inspectMode')} · {t('console.previewMode')}</span>}
                  {p !== 'codex' && typeof prof.version === 'string' && <span className="text-[10px] text-text-body">v{prof.version}</span>}
                </div>
                {p !== 'codex' && typeof prof.maxContext === 'number' && <div className="flex gap-2 mt-1 text-[10px] text-text-body flex-wrap">
                  <span>{t('console.context', { size: Number(prof.maxContext) / 1000 })}</span>
                  <span>{t('console.speed', { value: String(prof.avgSpeed) })}</span>
                  <span>{t('console.cost', { value: String(prof.costLevel) })}</span>
                  {typeof prof.fallback === 'string' && <span>{t('console.fallbackTo', { value: prof.fallback })}</span>}
                </div>}
              </div>
            ))}
          </div>
        </div>
        <div>
          <h4 className="text-xs font-medium text-text-body mb-2">{t('console.matchHistory')}</h4>
          <div className="space-y-1.5">
            {matchHistory.slice(0, 8).map((h) => (
              <button type="button" key={String(h.id)} disabled={!h.agentId || h.id === run?.id} onClick={() => openRun(String(h.id), h.provider === 'workbuddy')}
                className="flex w-full items-center gap-2 text-xs text-text-body glass-panel border border-card-border rounded px-2 py-1.5 hover:border-primary text-left">
                {h.provider ? <b>{h.mode === 'preview' ? t('console.previewMode') : String(h.provider)}</b> : null}
                <span className="truncate">{String(h.title)}</span>
                <span className="text-text-body text-[10px] ml-auto shrink-0">{String(h.created_at)}</span>
              </button>
            ))}
            {matchHistory.length === 0 && <p className="text-xs text-text-body">{t('console.noMatchHistory')}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
