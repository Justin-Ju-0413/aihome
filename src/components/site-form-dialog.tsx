'use client';
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useWorkbenchStore } from '@/stores/workbench-store';
import type { SiteView } from '@/stores/workbench-store';

const CATEGORIES = ['对话', 'API平台', '图像', '代码', '知识库', '搜索', '其他'];

export default function SiteFormDialog({ site, onClose }: { site: SiteView | null; onClose: () => void }) {
  const { t } = useI18n();
  const saveSite = useWorkbenchStore((s) => s.saveSite);
  const removeSite = useWorkbenchStore((s) => s.removeSite);
  const [name, setName] = useState(site?.name ?? '');
  const [url, setUrl] = useState(site?.url ?? '');
  const [category, setCategory] = useState(site?.category ?? '其他');
  const [tags, setTags] = useState((site?.tags ?? []).join(', '));
  const [notes, setNotes] = useState(site?.notes ?? '');
  const [error, setError] = useState('');

  const categoryLabel = (c: string): string => {
    switch (c) {
      case '对话': return t('workbench.catChat');
      case 'API平台': return t('workbench.catApi');
      case '图像': return t('workbench.catImage');
      case '代码': return t('workbench.catCode');
      case '知识库': return t('workbench.catKnowledge');
      case '搜索': return t('workbench.catSearch');
      default: return t('workbench.catOther');
    }
  };

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !url.trim()) {
      setError(t('workbench.nameUrlRequired'));
      return;
    }
    try {
      await saveSite({
        id: site?.id,
        name: name.trim(),
        url: url.trim(),
        category,
        tags: tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
        notes: notes.trim(),
      });
      onClose();
    } catch {
      setError(t('common.saveFailed'));
    }
  }

  async function handleDelete() {
    if (!site) return;
    await removeSite(site.id);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center scrim p-4" onClick={onClose}>
      <div
        className="panel w-full max-w-md rounded-[14px] p-5 shadow-[0_24px_64px_rgba(10,20,15,0.22)]"
        onClick={(e) => e.stopPropagation()}
        data-testid="site-form-dialog"
      >
        <h2 className="mb-4 font-heading text-lg font-semibold tracking-tight text-heading">{site ? t('workbench.editPlatform') : t('workbench.addPlatform')}</h2>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <label className="block text-sm text-text-body">
            {t('common.name')}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field mt-1 w-full px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="block text-sm text-text-body">
            {t('common.url')}
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="field mt-1 w-full px-2.5 py-1.5 text-sm placeholder:text-muted"
            />
          </label>
          <label className="block text-sm text-text-body">
            {t('common.category')}
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="field mt-1 w-full px-2.5 py-1.5 text-sm"
            >
              {CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
            </select>
          </label>
          <label className="block text-sm text-text-body">
            {t('workbench.tagsLabel')}
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              className="field mt-1 w-full px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="block text-sm text-text-body">
            {t('common.notes')}
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="field mt-1 w-full px-2.5 py-1.5 text-sm"
            />
          </label>
          {error && <p className="text-xs text-accent">{error}</p>}
          <div className="flex justify-between gap-2 border-t border-divider pt-3">
            <div className="flex gap-2">
              {site && (
                <button type="button" onClick={() => void handleDelete()} className="btn btn-danger px-3 py-1.5 text-sm">
                  {t('common.delete')}
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="btn btn-ghost px-3 py-1.5 text-sm">{t('common.cancel')}</button>
              <button type="submit" className="btn btn-primary px-3 py-1.5 text-sm">{t('common.save')}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
