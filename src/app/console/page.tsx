'use client';

import {useSearchParams} from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Settings, RefreshCw, Plus, FolderTree, Bot, GitBranch, LayoutDashboard, Sparkles, Wand2, History, MoreHorizontal, Check } from 'lucide-react';
import { toast } from 'sonner';
import dynamic from 'next/dynamic';
import { useConsoleStore } from '@/stores/console-store';
import { fvApi } from '@/lib/fv/api';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { useText } from '@/components/center/common';
import type { DictKey } from '@/lib/i18n';
import type { ConsoleTab } from '@/lib/fv/types';
import { FileTab } from '@/components/console/FileTab';
import { AgentTab } from '@/components/console/AgentTab';
const PipelinesTab=dynamic(()=>import('@/components/console/PipelinesTab').then(m=>m.PipelinesTab));
const DashboardTab=dynamic(()=>import('@/components/console/DashboardTab').then(m=>m.DashboardTab));
const HermesTab=dynamic(()=>import('@/components/console/HermesTab').then(m=>m.HermesTab));
import { MatchTab } from '@/components/console/MatchTab';
import { Network } from 'lucide-react';
import { IntegrationsTab } from '@/components/console/IntegrationsTab';
const HistoryTab=dynamic(()=>import('@/components/console/HistoryTab').then(m=>m.HistoryTab));
const SettingsDrawer=dynamic(()=>import('@/components/console/SettingsDrawer').then(m=>m.SettingsDrawer));
const CreateAgentModal=dynamic(()=>import('@/components/console/CreateAgentModal').then(m=>m.CreateAgentModal));

type TabDef = { id: ConsoleTab; labelKey: DictKey; icon: typeof Bot };
const PRIMARY_TABS: TabDef[] = [
  { id: 'match', labelKey: 'tab.match', icon: Wand2 },
  { id: 'files', labelKey: 'tab.files', icon: FolderTree },
  { id: 'agents', labelKey: 'common.agent', icon: Bot },
  { id: 'history', labelKey: 'tab.history', icon: History },
];
const MORE_TABS: TabDef[] = [
  { id: 'pipelines', labelKey: 'tab.pipelines', icon: GitBranch },
  { id: 'dashboard', labelKey: 'tab.dashboard', icon: LayoutDashboard },
  { id: 'hermes', labelKey: 'console.hermes', icon: Sparkles },
  { id: 'integrations', labelKey: 'tab.integrations', icon: Network },
];
const TABS: TabDef[] = [...PRIMARY_TABS, ...MORE_TABS];

export default function ConsolePage(){return <Suspense><ConsoleContent/></Suspense>}
function ConsoleContent() {
  const params=useSearchParams();
  const project=params.get('project');
  const requested=params.get('tab');
  const store = useConsoleStore();
  const running=store.runActive.length>0 || store.agents.some(a=>a.status==='running');
  const cursorRef = useRef(0);
  const { t } = useI18n();
  const l = useText();
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(()=>{
    const s=useConsoleStore.getState();
    const tab=TABS.find(t=>t.id===requested)?.id??'files';
    s.setActiveTab(tab);
    if(tab==='files')void s.loadTree(project||undefined);
    else void s.selectProject(project||undefined).catch(err=>toast.error(err.message));
    void s.loadRunActive();
    void s.loadAgents();
    if(tab==='match')void s.loadMatch();
  },[project,requested]);

  // 事件轮询：驱动增量刷新（替代原 WS 推送）
  useEffect(() => {
    let loading=false;
    const timer = setInterval(async () => {
      if(document.hidden||loading)return;
      loading=true;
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
      } finally { loading=false; }
    }, running?1500:15000);
    return () => clearInterval(timer);
  }, [running]);

  // Agent 状态轮询（FileVision 原本就有 5s 轮询兜底）
  useEffect(() => {
    const refresh=()=>{
      if(document.hidden)return;
      const s=useConsoleStore.getState();
      void s.loadAgents();void s.loadRunActive();
      if(s.activeTab==='match')void s.loadMatch();
    };
    document.addEventListener('visibilitychange',refresh);
    const timer=running?setInterval(refresh,8000):undefined;
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
  },[running]);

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

  const selectTab = (id: ConsoleTab) => {
    store.setActiveTab(id);
    const url=new URL(location.href);url.searchParams.set('tab',id);
    if(id!=='files')url.searchParams.delete('project');
    history.replaceState(null,'',url);
  };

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
      <header className="flex flex-wrap items-end justify-between gap-3 px-3 pb-3 pt-4 sm:px-6">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-heading">{t('console.title')}</h1>
          <p className="mt-1 text-sm text-muted">
            {t('console.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
              runningCount > 0
                ? 'border-primary/30 bg-primary/10 text-primary'
                : 'border-card-border bg-card text-muted'
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', runningCount > 0 ? 'bg-primary' : 'bg-muted/60')} />
            {runningCount > 0 ? t('console.agentsRunning', { count: runningCount }) : pendingCount > 0 ? t('console.agentsPending', { count: pendingCount }) : t('console.idle')}
          </span>
          <button
            onClick={() => void refreshAll()}
            className="btn btn-ghost p-2"
            title={t('common.refresh')}
            data-testid="console-refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            onClick={() => { void store.loadTemplates(); store.setCreateModalOpen(true); }}
            className="btn btn-primary"
            data-testid="console-create-agent"
          >
            <Plus className="h-4 w-4" /> {t('console.newAgent')}
          </button>
          <button
            onClick={() => {
              void store.loadSettings();
              store.setSettingsOpen(true);
            }}
            className="btn btn-ghost p-2"
            title={t('nav.settings')}
            data-testid="console-settings"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      <nav className="relative flex flex-wrap items-center gap-1 border-b border-divider px-3 sm:px-6" data-testid="console-tabs">
        {PRIMARY_TABS.map(({ id, labelKey, icon: Icon }) => (
          <button
            key={id}
            onClick={() => { setMoreOpen(false); selectTab(id); }}
            className={cn(
              '-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
              store.activeTab === id
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-primary'
            )}
            data-testid={`console-tab-${id}`}
          >
            <Icon className="h-4 w-4" />
            {t(labelKey)}
          </button>
        ))}
        <div className="relative shrink-0">
          <button
            onClick={() => setMoreOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            data-testid="console-tab-more"
            className={cn(
              '-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
              MORE_TABS.some((tab) => tab.id === store.activeTab)
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-primary'
            )}
          >
            <MoreHorizontal className="h-4 w-4" />
            {l('更多','More')}
          </button>
          {moreOpen && (
            <>
              <button className="fixed inset-0 z-10 cursor-default" tabIndex={-1} aria-label={l('关闭','Close')} onClick={() => setMoreOpen(false)} />
              <div role="menu" className="absolute left-0 top-full z-20 mt-1 min-w-40 rounded-lg border border-card-border bg-card p-1 shadow-lg">
                {MORE_TABS.map(({ id, labelKey, icon: Icon }) => (
                  <button
                    key={id}
                    role="menuitem"
                    onClick={() => { setMoreOpen(false); selectTab(id); }}
                    data-testid={`console-tab-${id}`}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-primary/5',
                      store.activeTab === id ? 'text-primary' : 'text-text-body'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="flex-1">{t(labelKey)}</span>
                    {store.activeTab === id && <Check className="h-3.5 w-3.5" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </nav>

      <div className="flex-1 overflow-auto">
        {store.activeTab === 'files' && <FileTab />}
        {store.activeTab === 'agents' && <AgentTab />}
        {store.activeTab === 'pipelines' && <PipelinesTab />}
        {store.activeTab === 'dashboard' && <DashboardTab />}
        {store.activeTab === 'hermes' && <HermesTab />}
        {store.activeTab === 'match' && <MatchTab key={[params.get('tool'),params.get('model'),params.get('account')].join('|')}/>}
        {store.activeTab === 'history' && <HistoryTab />}
        {store.activeTab === 'integrations' && <IntegrationsTab />}
      </div>

      {store.settingsOpen && <SettingsDrawer />}
      {store.createModalOpen && <CreateAgentModal />}
    </div>
  );
}
