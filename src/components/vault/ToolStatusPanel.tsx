'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useI18n, type DictKey } from '@/lib/i18n';
import { vaultFetch, type VaultStatus } from './LockScreen';

const FILE_STATE_KEYS: Record<string, DictKey> = {
  missing: 'vault.fileState.missing',
  conflict: 'vault.fileState.conflict',
  unwritable: 'vault.fileState.unwritable',
  locked: 'vault.fileState.locked',
};

export function ToolStatusPanel({
  tools, providers, onChanged,
}: {
  tools: VaultStatus['tools'];
  providers: VaultStatus['providers'];
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pickerTool, setPickerTool] = useState<string | null>(null);

  const activate = async (tool: string, providerId: string) => {
    const p=providers.find(item=>item.id===providerId);
    const entry=tools.find(t=>t.id===tool);
    if(!p || !entry?.revision || !window.confirm([t('console.bindPreview'),...(entry.files??[]),
      (entry.activeProviderName||tool)+' → '+p.name+' / '+p.model,p.baseUrl].join('\n')))return;
    setBusyId(tool);
    setPickerTool(null);
    try {
      const res = await vaultFetch('/api/vault/activate', {
        method: 'POST',
        body: JSON.stringify({ tool, providerId, revision:entry.revision }),
      });
      if (res.status === 409) {
        const body = (await res.json()) as { conflictDetail?: string };
        toast.error(t('vault.toast.conflict', { detail: body.conflictDetail ?? t('vault.toast.manualConflict') }));
      } else if (res.status === 423) {
        toast.error(t('vault.toast.sessionLocked'));
      } else if (!res.ok) {
        toast.error(t('vault.toast.activateFailed'));
      } else {
        toast.success(t('vault.toast.switched'));
        onChanged();
      }
    } catch {
      toast.error(t('vault.toast.network'));
    } finally {
      setBusyId(null);
    }
  };

  const deactivate = async (tool: string) => {
    const entry=tools.find(t=>t.id===tool);
    if(!entry?.revision||!window.confirm([t('console.unbindPreview'),...(entry.files??[]),entry.activeProviderName].join('\n')))return;
    setBusyId(tool);
    try {
      const res = await vaultFetch('/api/vault/deactivate', {
        method: 'POST',
        body: JSON.stringify({ tool,revision:entry.revision }),
      });
      if (res.status === 409) {
        const body = (await res.json()) as { conflictDetail?: string };
        toast.error(t('vault.toast.conflict', { detail: body.conflictDetail ?? t('vault.toast.manualConflict') }));
      } else if (!res.ok) {
        toast.error(t('vault.toast.restoreFailed'));
      } else {
        toast.success(t('vault.toast.restoredDefault'));
        onChanged();
      }
    } catch {
      toast.error(t('vault.toast.network'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-3">
      <h2 className="font-heading text-lg font-bold tracking-tight text-heading">{t('vault.toolStatus')}</h2>
      {tools.map((tool) => {
        const fileStateKey = FILE_STATE_KEYS[tool.fileState];
        const stateTone =
          tool.fileState === 'conflict' || tool.fileState === 'missing' || tool.fileState === 'unwritable'
            ? 'border-accent/30 bg-accent/10 text-accent'
            : 'border-card-border bg-divider/40 text-muted';
        return (
        <div key={tool.id} data-testid="vault-tool-row" className="panel p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-medium text-heading">{tool.label}</span>
            {tool.activeProviderName && (
              <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{tool.activeProviderName}</span>
            )}
            <span className={`rounded-full border px-2 py-0.5 text-xs ${stateTone}`}>
              {fileStateKey ? t(fileStateKey) : tool.fileState}
            </span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {providers.length > 0 && (
                <button
                  data-testid="vault-activate-btn"
                  onClick={() => setPickerTool(tool.id)}
                  disabled={busyId === tool.id || !tool.revision}
                  className="btn btn-primary px-3 py-1.5 text-xs"
                >
                  {t('vault.switch')}
                </button>
              )}
              <button
                data-testid="vault-deactivate-btn"
                onClick={() => deactivate(tool.id)}
                disabled={busyId === tool.id || !tool.activeProviderId || !tool.revision}
                className="btn btn-ghost px-3 py-1.5 text-xs"
              >
                {t('vault.restore')}
              </button>
            </div>
          </div>
          {tool.conflictDetail && (
            <p className="mt-2 text-xs text-accent">⚠ {tool.conflictDetail}</p>
          )}
          {tool.stale && (
            <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">⚠ {t('vault.staleWarning')}</p>
          )}
          {pickerTool === tool.id && (
            <div className="panel-inset mt-3 space-y-2 p-3">
              <p className="text-xs text-muted">{t('vault.chooseProvider')}</p>
              {providers.map((p) => (
                <button
                  key={p.id}
                  data-testid={`activate-provider-${p.id}`}
                  onClick={() => activate(tool.id, p.id)}
                  className="block w-full rounded-[6px] border border-card-border bg-card px-3 py-2 text-left text-sm text-text-body transition-colors hover:border-primary hover:text-primary"
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </div>
        );
      })}
    </section>
  );
}