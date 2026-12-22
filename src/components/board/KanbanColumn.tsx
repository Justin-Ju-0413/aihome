'use client';

import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import type { AgentNode, AgentGroup } from '@/lib/types';
import { AgentCard } from './AgentCard';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface KanbanColumnProps {
  group: AgentGroup;
  agents: AgentNode[];
  onAddAgent: (groupId: string) => void;
  onSelectAgent: (agent: AgentNode) => void;
}

export function KanbanColumn({ group, agents, onAddAgent, onSelectAgent }: KanbanColumnProps) {
  const { t } = useI18n();
  const { setNodeRef, isOver } = useDroppable({ id: group.id });

  return (
    <div className="panel flex flex-col w-80 flex-shrink-0 p-3">
      {/* Column Header */}
      <div className="flex items-center justify-between gap-2 mb-3 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2 h-2 rounded-full flex-shrink-0"
            style={{ backgroundColor: group.color }}
          />
          <h2 className="font-heading text-sm font-semibold tracking-tight text-heading truncate">
            {group.name}
          </h2>
        </div>
        <span className="data text-[11px] leading-none text-muted bg-background border border-divider px-1.5 py-1 rounded">
          {agents.length}
        </span>
      </div>

      {/* Cards Container */}
      <div
        ref={setNodeRef}
        className={cn(
          'flex-1 rounded-lg p-2 space-y-2.5 min-h-[200px] border border-dashed transition-colors',
          isOver ? 'border-primary bg-primary/5' : 'border-divider'
        )}
      >
        <SortableContext items={agents.map(a => a.id)} strategy={verticalListSortingStrategy}>
          {agents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              onSelect={onSelectAgent}
            />
          ))}
        </SortableContext>

        {/* Add Button */}
        <button
          onClick={() => onAddAgent(group.id)}
          className="w-full py-2.5 rounded-md text-sm text-muted hover:text-primary hover:bg-primary/5 transition-colors flex items-center justify-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          {t('board.column.addAgent')}
        </button>
      </div>
    </div>
  );
}
