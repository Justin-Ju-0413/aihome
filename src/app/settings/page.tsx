'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import pkg from '../../../package.json';
import { HealthPanel } from '@/components/settings/HealthPanel';
import { cn } from '@/lib/utils';
import { Save, Plus, Trash2, FolderOpen, RefreshCw, Download, HeartPulse } from 'lucide-react';
import { useAppStore } from '@/stores/app-store';
import { toast } from 'sonner';
import { useI18n } from '@/lib/i18n';
import { useText } from '@/components/center/common';
import { EndpointSettings } from '@/components/sync/EndpointSettings';
import { WorkbenchBalanceSection } from '@/components/settings/WorkbenchBalanceSection';
import type { WorkspaceConfig, AgentGroup } from '@/lib/types';

const DEFAULT_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316', '#ec4899'];

type SettingsTab = 'preferences' | 'diagnostics';
const SETTINGS_TABS: Array<{ id: SettingsTab; zh: string; en: string }> = [
  { id: 'preferences', zh: '偏好与工作区', en: 'Preferences' },
  { id: 'diagnostics', zh: '诊断', en: 'Diagnostics' },
];

export default function SettingsPage() {
  return <Suspense><SettingsContent /></Suspense>;
}

function SettingsContent() {
  const { t } = useI18n();
  const l = useText();
  const params = useSearchParams();
  const requested: SettingsTab = params.get('tab') === 'diagnostics' ? 'diagnostics' : 'preferences';
  const [tabState, setTabState] = useState({ param: requested, tab: requested });
  if (tabState.param !== requested) setTabState({ param: requested, tab: requested });
  const tab = tabState.tab;
  const setTab = (next: SettingsTab) => setTabState({ param: tabState.param, tab: next });
  const selectTab = (id: SettingsTab) => {
    setTab(id);
    const url = new URL(location.href);
    if (id === 'diagnostics') url.searchParams.set('tab', 'diagnostics'); else url.searchParams.delete('tab');
    history.replaceState(null, '', url);
  };
  const { setGroups } = useAppStore();
  const [config, setConfig] = useState<WorkspaceConfig | null>(null);
  const [newPath, setNewPath] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupColor, setNewGroupColor] = useState(DEFAULT_COLORS[0]);
  const [isSaving, setIsSaving] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/workspace');
      const data = await res.json();
      setConfig(data);
    } catch {
      toast.error(t('settings.page.loadFailed'));
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch workspace config on mount
    loadConfig();
  }, [loadConfig]);

  const handleSaveConfig = async () => {
    if (!config) return;
    setIsSaving(true);
    try {
      const res = await fetch('/api/workspace', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });
      if (res.ok) {
        toast.success(t('common.saved'));
      } else {
        toast.error(t('common.saveFailed'));
      }
    } catch {
      toast.error(t('common.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddPath = () => {
    if (!newPath.trim() || !config) return;
    setConfig({
      ...config,
      paths: [...config.paths, newPath.trim()]
    });
    setNewPath('');
  };

  const handleRemovePath = (index: number) => {
    if (!config) return;
    setConfig({
      ...config,
      paths: config.paths.filter((_, i) => i !== index)
    });
  };

  const handleAddGroup = () => {
    if (!newGroupName.trim() || !config) return;
    const newGroup: AgentGroup = {
      id: newGroupName.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0,48) || 'group-'+crypto.randomUUID().slice(0,8),
      name: newGroupName.trim(),
      color: newGroupColor,
      description: ''
    };
    setConfig({
      ...config,
      groups: [...config.groups, newGroup]
    });
    setGroups([...config.groups, newGroup]);
    setNewGroupName('');
  };

  const handleRemoveGroup = (id: string) => {
    if (!config) return;
    setConfig({
      ...config,
      groups: config.groups.filter(g => g.id !== id)
    });
    setGroups(config.groups.filter(g => g.id !== id));
  };

  const handleRescan = async () => {
    setIsScanning(true);
    try {
      const res = await fetch('/api/scan', { method: 'POST' });
      const data = await res.json();
      toast.success(t('settings.page.scanFound', { count: data.agents.length }));
      if (data.errors.length > 0) {
        data.errors.forEach((err: string) => toast.error(err));
      }
    } catch {
      toast.error(t('settings.page.scanFailed'));
    } finally {
      setIsScanning(false);
    }
  };

  const handleExport = () => {
    if (!config) return;
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aihome-config.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!config) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-pulse text-muted">{t('common.loading')}</div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-divider px-6 pb-5 pt-8">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-heading">{t('settings.page.title')}</h1>
          <p className="mt-1 text-sm text-muted">{t('settings.page.subtitle')}</p>
          {config?.readonly === true && (
            <p className="mt-2 text-xs text-accent" data-testid="readonly-banner">
              {t('settings.page.readonlyBanner')}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => selectTab('diagnostics')}
            data-testid="settings-health-link"
            className="btn btn-ghost"
          >
            <HeartPulse className="h-4 w-4" />
            {t('common.healthCheck')}
          </button>
          <button
            onClick={handleExport}
            className="btn btn-ghost"
          >
            <Download className="h-4 w-4" />
            {t('common.export')}
          </button>
          <button
            onClick={handleSaveConfig}
            disabled={isSaving || config?.readonly === true}
            data-testid="settings-save-btn"
            className="btn btn-primary"
            title={config?.readonly === true ? t('settings.page.readonlyTitle') : undefined}
          >
            <Save className="h-4 w-4" />
            {config?.readonly === true ? t('settings.page.readonlyMode') : isSaving ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </header>

      <nav className="center-tabs mx-6" data-testid="settings-tabs">
        {SETTINGS_TABS.map(({ id, zh, en }) => (
          <button
            key={id}
            type="button"
            data-testid={'settings-tab-' + id}
            onClick={() => selectTab(id)}
            className={cn(tab === id && 'current')}
            aria-current={tab === id ? 'page' : undefined}
          >
            {l(zh, en)}
          </button>
        ))}
      </nav>

      <div className="max-w-4xl w-full flex-1 space-y-5 overflow-auto px-6 py-6">
        {tab === 'diagnostics' ? (
          <HealthPanel />
        ) : (
          <>
        {/* Workspace Info */}
        <section className="panel p-5">
          <h2 className="font-heading text-base font-semibold text-heading mb-4">{t('common.workspace')}</h2>
          <div>
            <label className="block text-sm font-medium text-text-body mb-2">{t('common.name')}</label>
            <input
              type="text"
              value={config.name}
              onChange={(e) => setConfig({ ...config, name: e.target.value })}
              className="field w-full max-w-md px-3 py-2 text-sm"
            />
          </div>
        </section>

        {/* Scan Paths */}
        <section className="panel p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-heading text-base font-semibold text-heading">{t('settings.page.scanPaths')}</h2>
            <button
              onClick={handleRescan}
              disabled={isScanning}
              data-testid="settings-rescan-btn"
              className="btn btn-ghost px-3 py-1.5 text-sm"
            >
              <RefreshCw className={`h-4 w-4 ${isScanning ? 'animate-spin' : ''}`} />
              {t('common.refresh')}
            </button>
          </div>
          <p className="text-sm text-muted mb-4">{t('settings.page.scanPathsDesc')}</p>

          <div className="space-y-2 mb-4">
            {config.paths.map((path, index) => (
              <div key={index} className="flex items-center gap-3 panel-inset px-3 py-2.5">
                <FolderOpen className="h-4 w-4 shrink-0 text-muted" />
                <span className="flex-1 truncate font-mono text-sm text-text-body">{path}</span>
                <button
                  onClick={() => handleRemovePath(index)}
                  className="rounded-md p-1.5 text-muted transition-colors hover:bg-accent/10 hover:text-accent"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex gap-3">
            <input
              type="text"
              value={newPath}
              onChange={(e) => setNewPath(e.target.value)}
              placeholder="/path/to/agents"
              className="field flex-1 px-3 py-2 font-mono text-sm placeholder:text-muted"
              onKeyDown={(e) => e.key === 'Enter' && handleAddPath()}
            />
            <button
              onClick={handleAddPath}
              data-testid="settings-add-path-btn"
              className="btn btn-ghost"
            >
              <Plus className="h-4 w-4" />
              {t('common.add')}
            </button>
          </div>
        </section>

        {/* Groups */}
        <section className="panel p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-heading text-base font-semibold text-heading">{t('settings.page.groups')}</h2>
          </div>
          <p className="text-sm text-muted mb-4">{t('settings.page.groupsDesc')}</p>

          <div className="space-y-2 mb-4">
            {config.groups.map((group) => (
              <div key={group.id} className="flex items-center gap-3 panel-inset px-3 py-2.5">
                <div className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: group.color }} />
                <span className="flex-1 text-sm font-medium text-text-body">{group.name}</span>
                {group.id !== 'default' && (
                  <button
                    onClick={() => handleRemoveGroup(group.id)}
                    className="rounded-md p-1.5 text-muted transition-colors hover:bg-accent/10 hover:text-accent"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex gap-3 items-center">
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder={t('settings.page.groupNamePlaceholder')}
              className="field flex-1 px-3 py-2 text-sm placeholder:text-muted"
              onKeyDown={(e) => e.key === 'Enter' && handleAddGroup()}
            />
            <div className="flex gap-1">
              {DEFAULT_COLORS.map(color => (
                <button
                  key={color}
                  onClick={() => setNewGroupColor(color)}
                  className={`h-6 w-6 rounded-full border-2 transition-transform ${
                    newGroupColor === color ? 'scale-110 border-heading' : 'border-transparent hover:border-card-border'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            <button
              onClick={handleAddGroup}
              data-testid="settings-add-group-btn"
              className="btn btn-ghost"
            >
              <Plus className="h-4 w-4" />
              {t('common.add')}
            </button>
          </div>
        </section>

        {/* Workbench Balance */}
        <WorkbenchBalanceSection />

        {/* About */}
        <section className="panel p-5">
          <h2 className="font-heading text-base font-semibold text-heading mb-4">{t('settings.page.about')}</h2>
          <div className="text-sm text-muted space-y-1">
            <p>{t('settings.page.aboutTagline')}</p>
            <p className="data">{t('settings.page.aboutVersion', { version: pkg.version })}</p>
            <p>{t('settings.page.aboutBuiltWith')}</p>
            <p className="pt-2"><Link href="/onboarding" className="text-link">{l('重新运行配置向导','Run setup wizard again')} →</Link></p>
          </div>
        </section>

        <EndpointSettings />
          </>
        )}
      </div>
    </div>
  );
}
