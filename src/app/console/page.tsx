'use client';

import {useSearchParams} from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { Settings, RefreshCw, Plus, FolderTree, Bot, GitBranch, LayoutDashboard, Sparkles, Wand2, History } from 'lucide-react';
import { toast } from 'sonner';
import { useConsoleStore } from '@/stores/console-store';
import { fvApi } from '@/lib/fv/api';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import type { ConsoleTab } from '@/lib/fv/types';
import { FileTab } from '@/components/console/FileTab';
import { AgentTab } from '@/components/console/AgentTab';
import { PipelinesTab } from '@/components/console/PipelinesTab';
import { DashboardTab } from '@/components/console/DashboardTab';
import { HermesTab } from '@/components/console/HermesTab';
import { MatchTab } from '@/components/console/MatchTab';
import { HistoryTab } from '@/components/console/HistoryTab';
import { SettingsDrawer } from '@/components/console/SettingsDrawer';
import { CreateAgentModal } from '@/components/console/CreateAgentModal';

const TABS: Array<{ id: ConsoleTab; labelKey: DictKey; icon: typeof Bot }> = [
  { id: 'files', labelKey: 'tab.files', icon: FolderTree },
  { id: 'agents', labelKey: 'common.agent', icon: Bot },
  { id: 'pipelines', labelKey: 'tab.pipelines', icon: GitBranch },
  { id: 'dashboard', labelKey: 'tab.dashboard', icon: LayoutDashboard },
  { id: 'hermes', labelKey: 'console.hermes', icon: Sparkles },
  { id: 'match', labelKey: 'tab.match', icon: Wand2 },
  { id: 'history', labelKey: 'tab.history', icon: History },
];

export default function ConsolePage(){return <Suspense><ConsoleContent/></Suspense>}
function ConsoleContent() {
  const params=useSearchParams();
  const project=params.get('project');
  const requested=params.get('tab');
  const store = useConsoleStore();
  const cursorRef = useRef(0);
  const { t } = useI18n();

  // 首次挂载：全量拉数据。
  // 注意：不能用 [store] 作依赖——zustand 每次 set() 产生新 state 引用，
  // [store] 永远变化会让 effect 无限重跑，造成 /console 秒级几十个请求风暴。
  useEffect(() => {
    const s = useConsoleStore.getState();
    if(requested==='match')s.setActiveTab('match');
    else if(project||requested==='files')s.setActiveTab('files');
    void s.loadTree(project||undefined);
  },[project,requested]);
  useEffect(()=>{
    const s = useConsoleStore.getState();
    void s.loadAgents();
    void s.loadTemplates();
    void s.loadPipelines();
    void s.loadSettings();
  }, []);

  // 事件轮询：驱动增量刷新（替代原 WS 推送）
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const { events, cursor, gap } = await fvApi.events(cursorRef.current);
        if (gap) {
          // 事件缓冲已裁剪、cursor 落后：中间事件已丢失，重置 cursor 从缓冲起点
          // 重放（applyEvent 是触发刷新语义，重复应用安全）
          cursorRef.current = 0;
        }
        if (events.length > 0) {
          cursorRef.current = cursor;
          // 同一 tick 的多条事件按类型去重：只触发一次刷新语义
          const types = new Set(events.map((e: { type: string }) => e.type));
          for (const t of types) useConsoleStore.getState().applyEvent(t);
        }
      } catch {
        // 服务不可用时静默
      }
    }, 2500);
    return () => clearInterval(timer);
  }, []);

  // Agent 状态轮询（FileVision 原本就有 5s 轮询兜底）
  useEffect(() => {
    const timer = setInterval(() => void useConsoleStore.getState().loadAgents(), 5000);
    return () => clearInterval(timer);
  }, []);

  // tab 激活时按需刷新（跳过首次渲染——mount 已全量拉取，避免双份请求）
  const firstRenderRef = useRef(true);
  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    const s = useConsoleStore.getState();
    const tab = s.activeTab;
    if (tab === 'files' && !project) void s.loadTree();
    if (tab === 'agents') void s.loadAgents();
    if (tab === 'pipelines') {
      void s.loadPipelines();
      void s.loadAgents();
    }
    if (tab === 'dashboard') {
      void s.loadStats();
      void s.loadAgents();
    }
    if (tab === 'hermes') void s.loadHermes();
    if (tab === 'match') void s.loadMatch();
    if (tab === 'history') void s.loadHistory();
  }, [store.activeTab,project]);

  const runningCount = store.agents.filter((a) => a.status === 'running').length;
  const pendingCount = store.agents.filter((a) => a.status === 'pending').length;

  const refreshAll = async () => {
    await Promise.all([
      store.loadAgents(),
      store.loadTree(),
      store.loadPipelines(),
      store.loadStats(),
      store.loadHistory(),
    ]);
    toast.success(t('console.refreshed'));
  };

  return (
    <div className="h-full min-w-0 flex flex-col">
      <header className="px-3 sm:px-6 pt-4 pb-3 flex flex-wrap gap-3 items-end justify-between">
        <div>
          <h1 className="font-heading text-3xl font-bold text-heading">{t('console.title')}</h1>
          <div className="w-16 h-px bg-divider mt-2" />
          <p className="text-sm text-muted mt-2">
            {t('console.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium',
              runningCount > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-primary/10 text-primary'
            )}
          >
            <span className={cn('w-2 h-2 rounded-full', runningCount > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-primary/40')} />
            {runningCount > 0 ? t('console.agentsRunning', { count: runningCount }) : pendingCount > 0 ? t('console.agentsPending', { count: pendingCount }) : t('console.idle')}
          </span>
          <button
            onClick={() => void refreshAll()}
            className="p-2 hover:bg-primary/10 rounded-lg text-text-body"
            title={t('common.refresh')}
            data-testid="console-refresh"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
          <button
            onClick={() => store.setCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90"
            data-testid="console-create-agent"
          >
            <Plus className="w-4 h-4" /> {t('console.newAgent')}
          </button>
          <button
            onClick={() => {
              void store.loadSettings();
              store.setSettingsOpen(true);
            }}
            className="p-2 hover:bg-primary/10 rounded-lg text-text-body"
            title={t('nav.settings')}
            data-testid="console-settings"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      <nav className="px-3 sm:px-6 flex gap-1 overflow-x-auto border-b border-divider" data-testid="console-tabs">
        {TABS.map(({ id, labelKey, icon: Icon }) => (
          <button
            key={id}
            onClick={() => store.setActiveTab(id)}
            className={cn(
              'shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors',
              store.activeTab === id
                ? 'text-primary border-primary'
                : 'text-secondary hover:text-primary border-transparent'
            )}
            data-testid={`console-tab-${id}`}
          >
            <Icon className="w-4 h-4" />
            {t(labelKey)}
          </button>
        ))}
      </nav>

      <div className="flex-1 overflow-auto">
        {store.activeTab === 'files' && <FileTab />}
        {store.activeTab === 'agents' && <AgentTab />}
        {store.activeTab === 'pipelines' && <PipelinesTab />}
        {store.activeTab === 'dashboard' && <DashboardTab />}
        {store.activeTab === 'hermes' && <HermesTab />}
        {store.activeTab === 'match' && <MatchTab />}
        {store.activeTab === 'history' && <HistoryTab />}
      </div>

      {store.settingsOpen && <SettingsDrawer />}
      {store.createModalOpen && <CreateAgentModal />}
    </div>
  );
}
