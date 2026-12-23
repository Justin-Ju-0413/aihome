'use client';

import { useState, useEffect } from 'react';
import { X, Bot, Sparkles, FileText, FolderOpen, Trash2, Edit } from 'lucide-react';
import type { AgentNode } from '@/lib/types';
import { format } from 'date-fns';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface CardDetailProps {
  agent: AgentNode | null;
  onClose: () => void;
  onEdit: (agent: AgentNode) => void;
  onDelete: (agent: AgentNode) => void;
}

export function CardDetail({ agent, onClose, onEdit, onDelete }: CardDetailProps) {
  const { t } = useI18n();
  const [content, setContent] = useState<string>('');

  useEffect(() => {
    if (agent) {
      fetch(`/api/files?path=${encodeURIComponent(agent.filePath)}`)
        .then(res => res.json())
        .then(data => setContent(data.content || ''))
        .catch(err => console.error('Failed to load content:', err));
    }
  }, [agent]);

  if (!agent) return null;

  const typeIcon = agent.type === 'skill' ? <Sparkles className="h-4 w-4" /> : <Bot className="h-4 w-4" />;
  const typeColor = agent.type === 'skill'
    ? 'border-accent/30 bg-accent/5 text-accent'
    : 'border-primary/30 bg-primary/10 text-primary';

  return (
    <div data-testid="card-detail-modal" className="fixed inset-0 scrim flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="panel rounded-2xl shadow-2xl max-w-2xl w-full max-h-[80vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-divider">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className={cn('p-2 rounded-md border flex-shrink-0', typeColor)}>
                {typeIcon}
              </div>
              <div className="min-w-0">
                <h2 className="font-heading text-lg font-bold tracking-tight text-heading truncate">{agent.name}</h2>
                <div className="flex items-center gap-2 mt-1">
                  <span className={cn('data inline-flex items-center px-1.5 py-0.5 rounded border text-[11px] leading-none', typeColor)}>
                    {agent.type}
                  </span>
                  <span className="text-xs text-muted">•</span>
                  <span className="data text-xs text-muted">{agent.status}</span>
                </div>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-md hover:bg-primary/10 flex-shrink-0" aria-label={t('common.close')}>
              <X className="h-4 w-4 text-muted" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto flex-1">
          {/* Description */}
          <div className="mb-6">
            <h3 className="kicker mb-2">{t('common.description')}</h3>
            <p className="text-sm text-text-body leading-relaxed">{agent.description || t('board.agent.noDescriptionProvided')}</p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-3 mb-6">
            <div className="panel-inset p-4">
              <div className="flex items-center gap-2 text-muted mb-1.5">
                <FileText className="h-4 w-4" />
                <span className="text-sm">{t('board.detail.associatedFiles')}</span>
              </div>
              <p className="data text-2xl font-semibold text-heading">{agent.associatedFiles.total}</p>
              <div className="flex flex-wrap gap-x-2 text-xs text-muted mt-1">
                {agent.associatedFiles.scripts > 0 && <span>{t('board.detail.scriptsCount', { count: agent.associatedFiles.scripts })}</span>}
                {agent.associatedFiles.references > 0 && <span>{t('board.detail.refsCount', { count: agent.associatedFiles.references })}</span>}
                {agent.associatedFiles.assets > 0 && <span>{t('board.detail.assetsCount', { count: agent.associatedFiles.assets })}</span>}
              </div>
            </div>
            <div className="panel-inset p-4">
              <div className="flex items-center gap-2 text-muted mb-1.5">
                <FolderOpen className="h-4 w-4" />
                <span className="text-sm">{t('board.detail.directory')}</span>
              </div>
              <p className="data text-sm font-medium text-text-body truncate">{agent.dirPath.split('/').pop()}</p>
              <p className="data text-xs text-muted mt-1 truncate">{agent.dirPath}</p>
            </div>
          </div>

          {/* Metadata */}
          {agent.metadata && Object.keys(agent.metadata).length > 0 && (
            <div className="mb-6">
              <h3 className="kicker mb-2">{t('board.detail.metadata')}</h3>
              <div className="panel-inset p-4 space-y-2">
                {Object.entries(agent.metadata).map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-4 text-sm">
                    <span className="data text-muted">{key}</span>
                    <span className="data text-text-body truncate">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Content Preview */}
          <div className="mb-6">
            <h3 className="kicker mb-2">{t('board.detail.contentPreview')}</h3>
            <pre className="panel-inset p-4 text-xs text-text-body overflow-x-auto max-h-48 font-mono leading-relaxed">
              {content.slice(0, 1000)}{content.length > 1000 ? '\n...' : ''}
            </pre>
          </div>

          {/* File Info */}
          <div className="data text-xs text-muted space-y-1">
            <p>{t('board.detail.file', { path: agent.filePath })}</p>
            <p>{t('board.detail.created', { date: format(new Date(agent.createdAt), 'PPP pp') })}</p>
            <p>{t('board.detail.updated', { date: format(new Date(agent.updatedAt), 'PPP pp') })}</p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-5 border-t border-divider flex justify-end gap-2">
          <button
            onClick={() => onDelete(agent)}
            className="btn btn-danger"
          >
            <Trash2 className="h-4 w-4" />
            {t('common.delete')}
          </button>
          <button
            onClick={() => onEdit(agent)}
            className="btn btn-primary"
          >
            <Edit className="h-4 w-4" />
            {t('common.edit')}
          </button>
        </div>
      </div>
    </div>
  );
}
