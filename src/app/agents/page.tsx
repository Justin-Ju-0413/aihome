'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { LayoutGrid, KanbanSquare, Network } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useText } from '@/components/center/common';
import { AgentsListView } from '@/components/agents/AgentsListView';
import { AgentsBoardView } from '@/components/agents/AgentsBoardView';
import { AgentsGraphView } from '@/components/agents/AgentsGraphView';

type AgentsView = 'list' | 'board' | 'graph';
const VIEWS: Array<{ id: AgentsView; zh: string; en: string; icon: typeof LayoutGrid }> = [
  { id: 'list', zh: '列表', en: 'List', icon: LayoutGrid },
  { id: 'board', zh: '看板', en: 'Board', icon: KanbanSquare },
  { id: 'graph', zh: '关系图', en: 'Graph', icon: Network },
];

export default function AgentsPage() {
  return <Suspense><AgentsContent /></Suspense>;
}

function AgentsContent() {
  const l = useText();
  const params = useSearchParams();
  const requested = params.get('view');
  const view: AgentsView = requested === 'board' || requested === 'graph' ? requested : 'list';
  const [state, setState] = useState({ param: view, mode: view });
  if (state.param !== view) setState({ param: view, mode: view });
  const mode = state.mode;
  const setMode = (next: AgentsView) => setState({ param: state.param, mode: next });
  const select = (next: AgentsView) => {
    setMode(next);
    const url = new URL(location.href);
    if (next === 'list') url.searchParams.delete('view'); else url.searchParams.set('view', next);
    history.replaceState(null, '', url);
  };
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center justify-end border-b border-divider px-6 py-2.5">
        <div className="mode-choice" data-testid="agents-view-switch">
          {VIEWS.map(({ id, zh, en, icon: Icon }) => (
            <button
              key={id}
              type="button"
              data-testid={'agents-view-' + id}
              className={cn('whitespace-nowrap', mode === id && 'current')}
              aria-current={mode === id ? 'page' : undefined}
              onClick={() => select(id)}
            >
              <Icon className="h-4 w-4" />
              {l(zh, en)}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1">
        {mode === 'list' && <AgentsListView />}
        {mode === 'board' && <AgentsBoardView />}
        {mode === 'graph' && <AgentsGraphView />}
      </div>
    </div>
  );
}
