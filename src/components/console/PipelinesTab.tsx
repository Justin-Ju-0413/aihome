'use client';

import { useState } from 'react';
import { GitBranch, Plus, Play, X, Loader2, Bot, Zap, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useConsoleStore } from '@/stores/console-store';
import { fvApi } from '@/lib/fv/api';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import type { FvPipeline } from '@/lib/fv/types';

const PIPELINE_STATUS: Record<string, { labelKey: DictKey; cls: string }> = {
  completed: { labelKey: 'console.status.completed', cls: 'bg-primary/10 text-primary' },
  running: { labelKey: 'console.status.running', cls: 'bg-primary/15 text-primary' },
  error: { labelKey: 'console.status.error', cls: 'bg-accent/10 text-accent' },
  pending: { labelKey: 'console.status.pending', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
};

const PROVIDER_ICON: Record<string, typeof Bot> = { claude: Bot, codex: Zap, hermes: Sparkles };

export function PipelinesTab() {
  const pipelines = useConsoleStore((s) => s.pipelines);
  const [modalOpen, setModalOpen] = useState(false);
  const { t } = useI18n();

  return (
    <div className="p-6" data-testid="pipelines-tab">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-muted">{t('console.pipelineCount', { count: pipelines.length })}</p>
        <button
          onClick={() => setModalOpen(true)}
          className="btn btn-primary"
          data-testid="create-pipeline"
        >
          <Plus className="h-4 w-4" /> {t('console.newPipeline')}
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {pipelines.map((p) => (
          <PipelineCard key={p.id} pipeline={p} />
        ))}
        {pipelines.length === 0 && (
          <div className="col-span-full text-center py-16">
            <GitBranch className="h-10 w-10 text-card-border mx-auto mb-3" />
            <p className="text-muted text-sm">{t('console.noPipelines')}</p>
          </div>
        )}
      </div>

      {modalOpen && <CreatePipelineModal onClose={() => setModalOpen(false)} />}
    </div>
  );
}

function PipelineCard({ pipeline }: { pipeline: FvPipeline }) {
  const meta = PIPELINE_STATUS[pipeline.status] || PIPELINE_STATUS.pending;
  const { t } = useI18n();

  const start = async () => {
    try {
      await fvApi.startPipeline(pipeline.id);
      toast.success(t('console.pipelineStarted', { name: pipeline.name }));
      void useConsoleStore.getState().loadPipelines();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="panel p-4">
      <div className="flex items-center gap-2 mb-2">
        <h3 className="font-heading font-semibold text-heading">{pipeline.name}</h3>
        <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-medium', meta.cls)}>{t(meta.labelKey)}</span>
        {pipeline.status === 'pending' && (
          <button onClick={() => void start()} className="btn btn-primary ml-auto px-2 py-1 text-[10px]">
            <Play className="h-3 w-3" /> {t('console.start')}
          </button>
        )}
      </div>
      {pipeline.description && <p className="text-xs text-muted mb-3">{pipeline.description}</p>}
      <div className="flex items-center gap-1.5 flex-wrap">
        {pipeline.agents.map((a, i) => {
          const Icon = PROVIDER_ICON[a.provider] || Bot;
          return (
            <div key={a.id} className="flex items-center gap-1.5">
              <div className="panel-inset flex flex-col items-center gap-0.5 px-2 py-1.5">
                <Icon className="h-5 w-5 text-primary" />
                <span className="text-[10px] text-text-body max-w-24 truncate">{a.name}</span>
                <span className="data text-[10px] text-muted">{Math.round(a.progress)}%</span>
              </div>
              {i < pipeline.agents.length - 1 && <span className="text-muted">→</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CreatePipelineModal({ onClose }: { onClose: () => void }) {
  const cwd = useConsoleStore(s => s.treeRoot);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [agents, setAgents] = useState<Array<{ provider: string; name: string; prompt: string; target: string }>>([
    { provider: 'codex', name: '', prompt: '', target: '' },
  ]);
  const [saving, setSaving] = useState(false);
  const { t } = useI18n();

  const create = async () => {
    if (!cwd) return toast.error(t('console.chooseWorkspace'));
    if (!name.trim()) return toast.error(t('console.pipelineNameRequired'));
    if (agents.some((a) => !a.name.trim() || !a.prompt.trim())) return toast.error(t('console.agentRequired'));
    setSaving(true);
    try {
      const { id } = await fvApi.createPipeline({
        name, description,
        agents: agents.map((a) => ({ cwd, name: a.name, provider: a.provider, prompt: a.prompt, target: a.target })),
      });
      toast.success(t('console.pipelineCreated', { id: id.slice(0, 8) }));
      void useConsoleStore.getState().loadPipelines();
      onClose();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 scrim z-50 flex items-center justify-center p-6" onClick={onClose}>
      <div className="panel rounded-2xl shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-divider">
          <div><h3 className="font-heading font-semibold text-heading">{t('console.createPipelineTitle')}</h3>
            <p className="text-xs break-all text-muted">{cwd} · {t(agents.every(a => a.provider === 'codex') ? 'console.readOnlyHint' : 'console.externalHint')}</p></div>
          <button onClick={onClose} className="p-1 rounded-md text-muted hover:bg-primary/10 hover:text-primary" aria-label={t('common.close')}><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-auto p-4 space-y-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('console.pipelineNamePlaceholder')}
            className="field w-full px-3 py-2 text-sm text-text-body placeholder:text-muted focus:outline-none"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('console.descriptionOptional')}
            className="field w-full px-3 py-2 text-sm text-text-body placeholder:text-muted focus:outline-none"
          />
          <div className="space-y-2">
            {agents.map((ag, i) => (
              <div key={i} className="panel-inset p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="data text-xs text-muted shrink-0">#{i + 1}</span>
                  <select
                    value={ag.provider}
                    onChange={(e) => setAgents(agents.map((x, j) => (j === i ? { ...x, provider: e.target.value } : x)))}
                    className="field px-2 py-1 text-xs text-text-body focus:outline-none"
                  >
                    <option value="claude">Claude</option>
                    <option value="codex">Codex</option>
                    <option value="zcode">ZCode</option>
                    <option value="dsh">DSH</option>
                  </select>
                  <input
                    value={ag.name}
                    onChange={(e) => setAgents(agents.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                    placeholder={t('console.agentNamePlaceholder')}
                    className="field flex-1 px-2 py-1 text-sm text-text-body placeholder:text-muted focus:outline-none"
                  />
                  {agents.length > 1 && (
                    <button onClick={() => setAgents(agents.filter((_, j) => j !== i))} className="text-xs text-accent hover:underline">
                      {t('common.delete')}
                    </button>
                  )}
                </div>
                <textarea
                  value={ag.prompt}
                  onChange={(e) => setAgents(agents.map((x, j) => (j === i ? { ...x, prompt: e.target.value } : x)))}
                  placeholder={t('console.prompt')}
                  rows={2}
                  className="field w-full px-2 py-1 text-sm text-text-body placeholder:text-muted focus:outline-none"
                />
                <input
                  value={ag.target}
                  onChange={(e) => setAgents(agents.map((x, j) => (j === i ? { ...x, target: e.target.value } : x)))}
                  placeholder={t('console.targetPipelinePlaceholder')}
                  className="field w-full px-2 py-1 text-xs text-text-body placeholder:text-muted focus:outline-none"
                />
              </div>
            ))}
          </div>
          <button
            onClick={() => setAgents([...agents, { provider: 'codex', name: '', prompt: '', target: '' }])}
            className="text-xs text-primary hover:text-accent inline-flex items-center gap-1"
          >
            <Plus className="h-3 w-3" /> {t('console.addAgent')}
          </button>
        </div>
        <div className="px-4 py-3 border-t border-divider flex justify-end gap-2">
          <button onClick={onClose} className="btn btn-ghost">{t('common.cancel')}</button>
          <button
            onClick={() => void create()}
            disabled={saving}
            className="btn btn-primary"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t('common.create')}
          </button>
        </div>
      </div>
    </div>
  );
}
