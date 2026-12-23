'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { Plus, Trash2, Save } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

export function EndpointSettings() {
  const { t } = useI18n();
  const [endpoints, setEndpoints] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState('');
  const [newPath, setNewPath] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/sync/endpoints');
      const data = await res.json();
      if (res.ok) setEndpoints(data.endpoints);
      else toast.error(data.error ?? t('sync.endpoint.loadFailed'));
    } catch {
      toast.error(t('sync.endpoint.loadFailed'));
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch endpoints on mount
    load();
  }, [load]);

  const handleSave = async () => {
    try {
      const res = await fetch('/api/sync/endpoints', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoints }),
      });
      const data = await res.json();
      if (res.ok) {
        setEndpoints(data.endpoints);
        toast.success(t('sync.endpoint.saved'));
      } else {
        toast.error(data.error ?? t('sync.endpoint.saveFailed'));
      }
    } catch {
      toast.error(t('sync.endpoint.saveFailed'));
    }
  };

  const handleAdd = () => {
    if (!newName.trim() || !newPath.trim()) return;
    setEndpoints({ ...endpoints, [newName.trim()]: newPath.trim() });
    setNewName('');
    setNewPath('');
  };

  const handleRemove = (name: string) => {
    const next = { ...endpoints };
    delete next[name];
    setEndpoints(next);
  };

  return (
    <section className="panel p-5">
      <h2 className="mb-4 font-heading text-base font-semibold text-heading">{t('sync.endpoint.title')}</h2>
      <div className="mb-4 space-y-2">
        {Object.entries(endpoints).map(([name, p]) => (
          <div key={name} className="flex items-center gap-3">
            <span className="data w-32 shrink-0 truncate text-sm font-medium text-heading">{name}</span>
            <input
              value={p}
              onChange={(e) => setEndpoints({ ...endpoints, [name]: e.target.value })}
              className="field min-w-0 flex-1 px-3 py-2 font-mono text-sm"
            />
            <button
              onClick={() => handleRemove(name)}
              className="rounded-md p-1.5 text-muted transition-colors hover:bg-accent/10 hover:text-accent"
              aria-label={t('sync.endpoint.deleteLabel', { name })}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={t('sync.endpoint.namePlaceholder')}
          className="field w-40 px-3 py-2 text-sm placeholder:text-muted"
        />
        <input
          value={newPath}
          onChange={(e) => setNewPath(e.target.value)}
          placeholder={t('sync.endpoint.pathPlaceholder')}
          className="field min-w-0 flex-1 px-3 py-2 font-mono text-sm placeholder:text-muted"
        />
        <button onClick={handleAdd} className="btn btn-ghost">
          <Plus className="h-4 w-4" /> {t('common.add')}
        </button>
      </div>
      <button onClick={handleSave} className="btn btn-primary">
        <Save className="h-4 w-4" /> {t('sync.endpoint.saveAll')}
      </button>
    </section>
  );
}
