'use client';

import { useEffect, useRef, useState } from 'react';
import { Wand2, Play, Square, Loader2 } from 'lucide-react';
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

function RunOutputPanel({ runId, onAbort }: { runId: string; onAbort: () => void }) {
  const [lines, setLines] = useState<string[]>([]);
  const cursorRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const { t } = useI18n();

  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const { lines: newLines, cursor } = await fvApi.runOutput(runId, cursorRef.current);
        if (newLines.length > 0) {
          cursorRef.current = cursor;
          setLines((prev) => [...prev, ...newLines].slice(-500));
        }
      } catch {
        // 输出源可能已移除
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [runId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lines]);

  return (
    <div className="mt-4 panel overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 bg-primary/5 border-b border-divider">
        <span className="data text-xs font-medium text-heading">{t('console.realTimeOutput', { id: runId.slice(0, 8) })}</span>
        <button onClick={onAbort} className="btn btn-danger px-2 py-1 text-xs">
          <Square className="h-3 w-3" /> {t('common.terminate')}
        </button>
      </div>
      <pre className="panel-inset border-0 rounded-none data text-xs p-3 overflow-auto max-h-96 whitespace-pre-wrap text-text-body leading-relaxed">
        {lines.length === 0 ? t('console.waitingOutput') : lines.join('\n')}
      </pre>
      <div ref={bottomRef} />
    </div>
  );
}

export function MatchTab() {
  const matchHistory = useConsoleStore((s) => s.matchHistory);
  const loadMatch = useConsoleStore((s) => s.loadMatch);
  const [task, setTask] = useState('');
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [target, setTarget] = useState('');
  const [skill, setSkill] = useState('');
  const [cwd, setCwd] = useState('');
  const [capabilities, setCapabilities] = useState<Record<string, Record<string, unknown>> | null>(null);
  const [explain, setExplain] = useState<ExplainResult | null>(null);
  const [composite, setComposite] = useState<CompositeResult | null>(null);
  const [explainOpen, setExplainOpen] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const [running, setRunning] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const { t } = useI18n();

  useEffect(() => {
    void fvApi.runCapabilities().then((c) => setCapabilities(c as Record<string, Record<string, unknown>>)).catch(() => {});
  }, []);

  const analyze = async () => {
    if (!task.trim()) return toast.error(t('console.enterTaskDesc'));
    setExplaining(true);
    try {
      const [e, c] = await Promise.all([
        fvApi.runExplain({ task, provider: provider || undefined, model: model || undefined, skill: skill || undefined }),
        fvApi.runComposite({ task, provider: provider || undefined, model: model || undefined, target: target || undefined, skill: skill || undefined, cwd: cwd || undefined }),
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

  const execute = async () => {
    if (!task.trim()) return toast.error(t('console.enterTaskDesc'));
    try {
      const result = await fvApi.run({
        task,
        provider: provider || undefined,
        model: model || undefined,
        target: target || undefined,
        skill: skill || undefined,
        cwd: cwd || undefined,
      });
      if (result.error === 'concurrency_limit') {
        toast.error((result.message as string) || t('console.concurrencyLimit'));
        return;
      }
      setRunId(result.runId as string);
      setRunning(true);
      toast.success(t('console.dispatched', { provider: String(result.providerName), model: result.model ? '/' + result.model : '' }));
      void loadMatch();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const abort = async () => {
    if (!runId) return;
    try {
      await fvApi.runAbort(runId);
      setRunning(false);
      toast.success(t('console.terminated'));
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const providerEntries = capabilities ? Object.entries(capabilities) : [];
  const selProvider = provider || explain?.selectedProvider || '';

  return (
    <div className="p-6 max-w-4xl space-y-4" data-testid="match-tab">
      {/* 快捷任务 */}
      <div className="flex flex-wrap gap-2">
        {QUICK_TASKS.map((q) => (
          <button
            key={q.labelKey}
            onClick={() => setTask(t(q.taskKey))}
            className="px-3 py-1.5 rounded-full text-xs border border-card-border text-text-body hover:border-primary/40 hover:text-primary transition-colors"
          >
            {t(q.labelKey)}
          </button>
        ))}
      </div>

      <textarea
        value={task}
        onChange={(e) => setTask(e.target.value)}
        rows={4}
        placeholder={t('console.taskPlaceholder')}
        className="field w-full px-3 py-2 text-sm text-text-body placeholder:text-muted focus:outline-none"
        data-testid="match-task"
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        <select value={provider} onChange={(e) => setProvider(e.target.value)} className="field px-2 py-1.5 text-xs text-text-body focus:outline-none">
          <option value="">{t('console.autoDispatch')}</option>
          <option value="claude">Claude</option>
          <option value="codex">Codex</option>
          <option value="hermes">Hermes</option>
        </select>
        <input value={model} onChange={(e) => setModel(e.target.value)} placeholder={t('console.modelPlaceholder')} className="field px-2 py-1.5 text-xs text-text-body placeholder:text-muted focus:outline-none" />
        <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder={t('console.matchTargetPlaceholder')} className="field px-2 py-1.5 text-xs text-text-body placeholder:text-muted focus:outline-none" />
        <input value={skill} onChange={(e) => setSkill(e.target.value)} placeholder={t('console.skillHermes')} className="field px-2 py-1.5 text-xs text-text-body placeholder:text-muted focus:outline-none" />
        <input value={cwd} onChange={(e) => setCwd(e.target.value)} placeholder={t('console.workdirPlaceholder')} className="field px-2 py-1.5 text-xs text-text-body placeholder:text-muted focus:outline-none" />
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => void analyze()}
          disabled={explaining}
          className="btn btn-ghost"
          data-testid="match-analyze"
        >
          {explaining ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} {t('console.scheduleAnalyze')}
        </button>
        <button
          onClick={() => void execute()}
          disabled={running && !runId}
          className="btn btn-primary"
          data-testid="match-execute"
        >
          <Play className="h-4 w-4" /> {t('common.executing')}
        </button>
      </div>

      {/* 调度分析结果 */}
      {explain && explainOpen && (
        <div className="panel p-4 space-y-3" data-testid="match-explain">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-heading font-semibold text-heading text-sm">{t('console.scheduleAnalyze')}</h4>
            <span className="data text-xs text-muted">{explain.taskType} · {explain.taskSize}</span>
            <span className="data ml-auto text-xs text-primary font-medium">{explain.selectedProviderName} / {explain.selectedModel || t('console.defaultModel')}</span>
          </div>
          {composite?.composite && (
            <div className="space-y-1">
              <p className="text-xs text-muted">{t('console.compositeTask', { count: composite.parts.length })}</p>
              {composite.parts.map((p, i) => (
                <div key={i} className="panel-inset flex items-center gap-2 text-xs text-text-body px-2 py-1">
                  <span>{p.taskIcon}</span>
                  <span className="truncate">{p.task}</span>
                  <span className="data ml-auto text-primary shrink-0">{p.provider}{p.model ? '/' + p.model : ''}</span>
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
              <div key={s.provider} className="panel-inset p-2 text-center">
                <p className="text-xs font-medium text-heading">{s.name}</p>
                <p className="data text-[10px] text-muted">×{s.modifier}{s.historyBias ? t('console.historyBias', { percent: (s.historyBias * 100).toFixed(0) }) : ''}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 实时输出 */}
      {runId && <RunOutputPanel runId={runId} onAbort={() => void abort()} />}

      {/* 能力对比 + 历史 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-divider">
        <div>
          <h4 className="text-xs font-medium text-muted mb-2">{t('console.agentCapabilities')}</h4>
          <div className="space-y-2">
            {providerEntries.map(([p, prof]) => (
              <div key={p} className={cn('panel p-3', selProvider === p && 'border-primary')}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-heading">{String(prof.name)}</span>
                  <span className="data text-[10px] text-muted">v{String(prof.version)}</span>
                </div>
                <div className="data flex gap-2 mt-1 text-[10px] text-muted flex-wrap">
                  <span>{t('console.context', { size: Number(prof.maxContext) / 1000 })}</span>
                  <span>{t('console.speed', { value: String(prof.avgSpeed) })}</span>
                  <span>{t('console.cost', { value: String(prof.costLevel) })}</span>
                  <span>{t('console.fallbackTo', { value: String(prof.fallback) })}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h4 className="text-xs font-medium text-muted mb-2">{t('console.matchHistory')}</h4>
          <div className="space-y-1.5">
            {matchHistory.slice(0, 8).map((h) => (
              <div key={Number(h.id)} className="panel flex items-center gap-2 text-xs text-text-body px-2.5 py-1.5">
                <span className="truncate">{String(h.title)}</span>
                <span className="data text-muted text-[10px] ml-auto shrink-0">{String(h.created_at)}</span>
              </div>
            ))}
            {matchHistory.length === 0 && <p className="text-xs text-muted">{t('console.noMatchHistory')}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
