'use client';
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useWorkbenchStore } from '@/stores/workbench-store';
import type { SiteView } from '@/stores/workbench-store';
import type { KeyView } from '@/lib/workbench/types';

const PROVIDERS = ['deepseek', 'openai', 'openrouter', 'none'];

export default function KeyDialog({ site, onClose }: { site: SiteView; onClose: () => void }) {
  const { t } = useI18n();
  const saveKey = useWorkbenchStore((s) => s.saveKey);
  const deleteKey = useWorkbenchStore((s) => s.deleteKey);
  const setCurrentKey = useWorkbenchStore((s) => s.setCurrentKey);
  const [keys, setKeys] = useState<KeyView[]>([]);
  const [label, setLabel] = useState('');
  const [provider, setProvider] = useState(site.currentKey?.provider ?? 'deepseek');
  const [key, setKey] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/workbench/keys?siteId=${encodeURIComponent(site.id)}`)
      .then((r) => r.json())
      .then((d) => setKeys(d.keys))
      .catch(() => setKeys([]));
  }, [site.id]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!key.trim()) {
      setError(t('key.errorEmpty'));
      return;
    }
    try {
      await saveKey(site.id, { label: label.trim() || t('key.defaultLabel'), provider, key: key.trim() });
      onClose();
    } catch {
      setError(t('common.saveFailed'));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center scrim p-4" onClick={onClose}>
      <div
        className="panel w-full max-w-md rounded-[14px] p-5 shadow-[0_24px_64px_rgba(10,20,15,0.22)]"
        onClick={(e) => e.stopPropagation()}
        data-testid="key-dialog"
      >
        <h2 className="mb-4 font-heading text-lg font-semibold tracking-tight text-heading">{t('key.title', { name: site.name })}</h2>

        {keys.length > 0 && (
          <div className="mb-4 space-y-1.5">
            {keys.map((k) => (
              <div key={k.id} className="panel-inset flex items-center justify-between gap-2 px-2.5 py-1.5">
                <div className="min-w-0 text-xs">
                  <span className="font-medium text-heading">{k.label}</span>{' '}
                  <span className="data text-muted">{k.masked}</span>
                  {k.isCurrent && <span className="ml-1 font-medium text-primary">{t('common.current')}</span>}
                </div>
                <div className="flex shrink-0 gap-1">
                  {!k.isCurrent && (
                    <button onClick={() => void setCurrentKey(site.id, k.id)} className="btn btn-ghost px-1.5 py-0.5 text-xs">
                      {t('common.setCurrent')}
                    </button>
                  )}
                  <button onClick={() => void deleteKey(k.id)} className="btn btn-danger px-1.5 py-0.5 text-xs">
                    {t('common.delete')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <label className="block text-sm text-text-body">
            label
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t('key.defaultLabel')}
              className="field mt-1 w-full px-2.5 py-1.5 text-sm placeholder:text-muted"
            />
          </label>
          <label className="block text-sm text-text-body">
            provider
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="field mt-1 w-full px-2.5 py-1.5 text-sm"
            >
              {PROVIDERS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label className="block text-sm text-text-body">
            key
            <input
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="sk-..."
              className="field data mt-1 w-full px-2.5 py-1.5 text-sm placeholder:text-muted"
            />
          </label>
          {error && <p className="text-xs text-accent">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-divider pt-3">
            <button type="button" onClick={onClose} className="btn btn-ghost px-3 py-1.5 text-sm">{t('common.cancel')}</button>
            <button type="submit" className="btn btn-primary px-3 py-1.5 text-sm">{t('common.save')}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
