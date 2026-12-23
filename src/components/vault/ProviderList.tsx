'use client';

import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PROVIDER_TEMPLATES } from '@/lib/vault/providers';
import { useI18n } from '@/lib/i18n';
import { vaultFetch, type VaultStatus } from './LockScreen';

export function ProviderList({
  providers, onChanged,
}: {
  providers: VaultStatus['providers'];
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', baseUrl: '', model: '', apiKey: '' });

  const openNew = () => {
    setEditingId(null);
    setForm({ name: '', baseUrl: '', model: '', apiKey: '' });
    setFormOpen(true);
  };

  const openEdit = (p: VaultStatus['providers'][number]) => {
    setEditingId(p.id);
    setForm({ name: p.name, baseUrl: p.baseUrl, model: p.model, apiKey: '' });
    setFormOpen(true);
  };

  const applyTemplate = (templateId: string) => {
    const t = PROVIDER_TEMPLATES.find((p) => p.id === templateId);
    if (!t) return;
    setForm((f) => ({ ...f, name: t.name, baseUrl: t.baseUrl, model: t.model }));
  };

  const save = async () => {
    setBusy(true);
    try {
      const res = await vaultFetch('/api/vault/providers', {
        method: 'POST',
        body: JSON.stringify({ id: editingId ?? undefined, ...form }),
      });
      if (res.status === 409) {
        toast.error(t('vault.toast.providerInUse'));
      } else if (res.status === 423) {
        toast.error(t('vault.toast.sessionLocked'));
      } else if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        toast.error(body.error ?? t('vault.toast.saveFailed'));
      } else {
        toast.success(editingId ? t('vault.toast.updated') : t('vault.toast.added'));
        setFormOpen(false);
        onChanged();
      }
    } catch {
      toast.error(t('vault.toast.network'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: VaultStatus['providers'][number]) => {
    setBusy(true);
    try {
      const res = await vaultFetch(`/api/vault/providers/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
      if (res.status === 409) {
        toast.error(t('vault.toast.providerInUse'));
      } else if (!res.ok) {
        toast.error(t('vault.toast.deleteFailed'));
      } else {
        toast.success(t('vault.toast.deleted'));
        onChanged();
      }
    } catch {
      toast.error(t('vault.toast.network'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-lg font-bold tracking-tight text-heading">Provider</h2>
        <button
          data-testid="vault-add-provider"
          onClick={openNew}
          className="btn btn-primary text-sm"
        >
          {t('vault.add')}
        </button>
      </div>

      {formOpen && (
        <div className="panel space-y-3 p-4">
          <div className="flex items-center gap-2">
            <select
              aria-label={t('vault.template')}
              onChange={(e) => applyTemplate(e.target.value)}
              defaultValue=""
              className="field px-2.5 py-1.5 text-sm"
            >
              <option value="">{t('vault.prefillFromTemplate')}</option>
              {PROVIDER_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
              ))}
            </select>
            <button onClick={() => setFormOpen(false)} className="btn btn-ghost ml-auto px-3 py-1.5 text-xs">{t('common.close')}</button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              data-testid="provider-name" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={t('vault.name')}
              className="field w-full px-3 py-2 text-sm placeholder:text-muted"
            />
            <input
              data-testid="provider-baseurl" value={form.baseUrl}
              onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
              placeholder="Base URL"
              className="field w-full px-3 py-2 font-mono text-sm placeholder:text-muted"
            />
            <input
              data-testid="provider-model" value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
              placeholder={t('vault.model')}
              className="field w-full px-3 py-2 font-mono text-sm placeholder:text-muted"
            />
            <input
              data-testid="provider-apikey" type="password" value={form.apiKey}
              onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
              placeholder="API Key"
              className="field w-full px-3 py-2 font-mono text-sm placeholder:text-muted"
            />
          </div>
          <button
            data-testid="provider-save" onClick={save} disabled={busy}
            className="btn btn-primary text-sm"
          >
            {t('common.save')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {providers.map((p) => (
          <div key={p.id} data-testid="vault-provider-card" className="panel space-y-2 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-heading text-sm font-semibold text-heading">{p.name}</span>
              <span className="data shrink-0 text-xs text-muted">{p.apiKeyMasked}</span>
            </div>
            <div className="space-y-1">
              <p className="data truncate text-xs text-text-body" title={p.model}>{p.model}</p>
              <p className="data break-all text-xs text-muted" title={p.baseUrl}>{p.baseUrl}</p>
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => openEdit(p)} className="btn btn-ghost px-2.5 py-1 text-xs">
                <Pencil className="h-3.5 w-3.5" />
                {t('common.edit')}
              </button>
              <button onClick={() => remove(p)} disabled={busy} className="btn btn-danger px-2.5 py-1 text-xs">
                <Trash2 className="h-3.5 w-3.5" />
                {t('common.delete')}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}