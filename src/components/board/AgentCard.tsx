'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Bot, Sparkles, FileText, FolderOpen, MoreVertical } from 'lucide-react';
import { useState } from 'react';
import type { AgentNode } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';

interface AgentCardProps {
  agent: AgentNode;
  onSelect: (agent: AgentNode) => void;
}

export function AgentCard({ agent, onSelect }: AgentCardProps) {
  const { t } = useI18n();
  const [showMenu, setShowMenu] = useState(false);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: agent.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const typeIcon = agent.type === 'skill'
    ? <Sparkles className="h-3 w-3" />
    : <Bot className="h-3 w-3" />;
  const typeColor = agent.type === 'skill'
    ? 'border-accent/30 bg-accent/5 text-accent'
    : 'border-primary/30 bg-primary/10 text-primary';
  const statusColor = agent.status === 'active'
    ? 'bg-primary'
    : agent.status === 'draft'
      ? 'bg-accent'
      : 'bg-muted';

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(
        'panel p-3.5 cursor-grab active:cursor-grabbing transition-colors',
        'hover:border-primary',
        isDragging && 'opacity-50 border-primary'
      )}
      onClick={(e) => {
        if (!isDragging) {
          e.stopPropagation();
          onSelect(agent);
        }
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={cn('data inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] leading-none', typeColor)}>
            {typeIcon}
            {agent.type}
          </span>
          <span
            className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', statusColor)}
            title={agent.status}
          />
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setShowMenu(!showMenu);
          }}
          className="p-1 rounded hover:bg-primary/10"
        >
          <MoreVertical className="h-4 w-4 text-muted" />
        </button>
      </div>

      {/* Title */}
      <h3 className="font-heading text-sm font-semibold tracking-tight text-heading mb-1 line-clamp-1">
        {agent.name}
      </h3>

      {/* Description */}
      <p className="text-sm text-text-body line-clamp-2 mb-3">
        {agent.description || t('board.agent.noDescription')}
      </p>

      {/* Footer */}
      <div className="flex items-center gap-3 text-xs text-muted pt-2 border-t border-divider">
        {agent.associatedFiles.total > 0 && (
          <span className="data flex items-center gap-1 flex-shrink-0">
            <FileText className="h-3.5 w-3.5" />
            {t('board.agent.filesCount', { count: agent.associatedFiles.total })}
          </span>
        )}
        <span className="data flex items-center gap-1 min-w-0">
          <FolderOpen className="h-3.5 w-3.5 flex-shrink-0" />
          <span className="truncate">{agent.dirPath.split('/').pop()}</span>
        </span>
      </div>
    </div>
  );
}
