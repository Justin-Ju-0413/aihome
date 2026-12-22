'use client';

import { useState, useEffect, use, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Save, Trash2, FileText, FolderOpen } from 'lucide-react';
import { toast } from 'sonner';
import MDEditor from '@uiw/react-md-editor';
import type { AgentNode } from '@/lib/types';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export default function AgentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { t } = useI18n();
  const [agent, setAgent] = useState<AgentNode | null>(null);
  const [frontmatter, setFrontmatter] = useState<Record<string, unknown>>({});
  const [markdownBody, setMarkdownBody] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'edit' | 'files' | 'preview'>('edit');

  const loadAgent = useCallback(async () => {
    try {
      const res = await fetch(`/api/agents/${id}`);
      const data = await res.json();
      setAgent(data);

      if (data.parsed) {
        setFrontmatter(data.parsed.data || {});
        setMarkdownBody(data.parsed.content || '');
      } else {
        setMarkdownBody(data.content);
      }

      // Load file tree
      const treeRes = await fetch(`/api/files?path=${encodeURIComponent(data.dirPath)}`);
      if (treeRes.ok) {
        // Build file tree client-side would need a separate API
        // For now, just set empty
      }
    } catch {
      toast.error(t('agents.detail.loadFailed'));
      router.push('/agents');
    }
  }, [id, router, setAgent, setFrontmatter, setMarkdownBody, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch agent detail on mount / id change
    loadAgent();
  }, [loadAgent]);

  const handleSave = async () => {
    if (!agent) return;
    setIsSaving(true);

    try {
      const isSkill = agent.filePath.endsWith('SKILL.md');
      const body = isSkill
        ? { frontmatter, body: markdownBody }
        : { content: markdownBody };

      const res = await fetch(`/api/agents/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (res.ok) {
        toast.success(t('agents.detail.saved'));
      } else {
        toast.error(t('agents.detail.saveFailed'));
      }
    } catch {
      toast.error(t('agents.detail.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!agent || !window.confirm(t('board.card.confirmDelete', { name: agent.name }))) return;

    try {
      await fetch(`/api/agents/${id}`, { method: 'DELETE' });
      toast.success(t('board.card.deleted'));
      router.push('/agents');
    } catch {
      toast.error(t('agents.detail.deleteFailed'));
    }
  };

  if (!agent) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="animate-pulse text-sm text-muted">{t('common.loading')}</div>
      </div>
    );
  }

  const typeColor = agent.type === 'skill'
    ? 'bg-secondary/15 text-primary'
    : 'bg-primary/10 text-primary';

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="border-b border-divider bg-card px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => router.back()} className="btn btn-ghost h-8 w-8 shrink-0 p-0">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-heading text-xl font-bold tracking-tight text-heading">{agent.name}</h1>
              <div className="mt-1 flex items-center gap-2">
                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${typeColor}`}>
                  {agent.type}
                </span>
                <span className="text-xs text-muted">•</span>
                <span className="data truncate text-xs text-muted">{agent.filePath.split('/').slice(-2).join('/')}</span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleDelete}
              data-testid="agent-detail-delete-btn"
              className="btn btn-danger px-3 py-1.5 text-sm"
            >
              <Trash2 className="h-4 w-4" />
              {t('common.delete')}
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              data-testid="agent-detail-save-btn"
              className="btn btn-primary px-3 py-1.5 text-sm"
            >
              <Save className="h-4 w-4" />
              {isSaving ? t('common.saving') : t('common.save')}
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-4 flex gap-1">
          {(['edit', 'files', 'preview'] as const).map(tab => (
            <button
              key={tab}
              type="button"
              data-testid={`tab-${tab}`}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'rounded-[6px] px-3 py-1.5 text-sm font-medium transition-colors',
                activeTab === tab ? 'bg-primary/10 text-primary' : 'text-muted hover:bg-primary/5 hover:text-text-body'
              )}
            >
              {t(tabLabels[tab] as 'agents.detail.tabEdit' | 'agents.detail.tabFiles' | 'agents.detail.tabPreview')}
            </button>
          ))}
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {activeTab === 'edit' && (
          <div className="space-y-6 p-6">
            {/* Frontmatter Editor (for SKILL.md) */}
            {agent.type === 'skill' && Object.keys(frontmatter).length > 0 && (
              <div className="panel p-6">
                <h2 className="mb-4 font-heading text-lg font-semibold tracking-tight text-heading">{t('agents.detail.metadataFrontmatter')}</h2>
                <div className="grid grid-cols-2 gap-4">
                  {Object.entries(frontmatter).map(([key, value]) => (
                    <div key={key}>
                      <label className="mb-1 block text-sm font-medium text-text-body">{key}</label>
                      {typeof value === 'string' ? (
                        <input
                          type="text"
                          value={value}
                          onChange={(e) => setFrontmatter({ ...frontmatter, [key]: e.target.value })}
                          className="field w-full px-3 py-2 text-sm"
                        />
                      ) : (
                        <textarea
                          value={JSON.stringify(value, null, 2)}
                          onChange={(e) => {
                            try {
                              setFrontmatter({ ...frontmatter, [key]: JSON.parse(e.target.value) });
                            } catch {}
                          }}
                          rows={3}
                          className="field data w-full px-3 py-2 text-sm"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Markdown Editor */}
            <div className="panel overflow-hidden">
              <div className="border-b border-divider bg-primary/5 px-4 py-2.5">
                <h2 className="text-sm font-medium text-text-body">{t('agents.detail.content')}</h2>
              </div>
              <div data-color-mode="light">
                <MDEditor
                  value={markdownBody}
                  onChange={(val) => setMarkdownBody(val || '')}
                  height={500}
                  preview="live"
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'files' && (
          <div className="p-6">
            <div className="panel p-6">
              <h2 className="mb-4 flex items-center gap-2 font-heading text-lg font-semibold tracking-tight text-heading">
                <FolderOpen className="h-4 w-4 text-primary" />
                {t('agents.detail.filesIn', { name: agent.dirPath.split('/').pop() || '' })}
              </h2>
              <div className="panel-inset space-y-1 p-1">
                <FileRow name="AGENTS.md" isMain />
                {agent.type === 'skill' && <FileRow name="SKILL.md" isMain />}
              </div>
              <div className="mt-4 space-y-1 text-sm text-muted">
                <p>{t('agents.detail.directory', { path: agent.dirPath })}</p>
                <p>{t('agents.detail.associatedFiles', { count: agent.associatedFiles.total })}</p>
                {agent.associatedFiles.scripts > 0 && <p>{t('agents.detail.scriptsCount', { count: agent.associatedFiles.scripts })}</p>}
                {agent.associatedFiles.references > 0 && <p>{t('agents.detail.referencesCount', { count: agent.associatedFiles.references })}</p>}
                {agent.associatedFiles.assets > 0 && <p>{t('agents.detail.assetsCount', { count: agent.associatedFiles.assets })}</p>}
                {agent.associatedFiles.rules > 0 && <p>{t('agents.detail.rulesCount', { count: agent.associatedFiles.rules })}</p>}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'preview' && (
          <div className="p-6">
            <div className="panel p-6">
              <div data-color-mode="light" className="prose max-w-none">
                <MDEditor.Markdown source={markdownBody} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const tabLabels: Record<'edit' | 'files' | 'preview', string> = {
  edit: 'agents.detail.tabEdit',
  files: 'agents.detail.tabFiles',
  preview: 'agents.detail.tabPreview',
};

function FileRow({ name, isMain }: { name: string; isMain?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3 rounded-[6px] px-3 py-2 transition-colors hover:bg-primary/5">
      <FileText className={`h-4 w-4 ${isMain ? 'text-primary' : 'text-muted'}`} />
      <span className="text-sm text-text-body">{name}</span>
      {isMain && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{t('agents.detail.main')}</span>}
    </div>
  );
}
