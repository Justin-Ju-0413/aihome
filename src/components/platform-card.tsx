'use client';
import BalanceBadge from './balance-badge';
import { useI18n } from '@/lib/i18n';
import { useWorkbenchStore } from '@/stores/workbench-store';
import type { SiteView } from '@/stores/workbench-store';

export default function PlatformCard({ site, onEdit, onConfigKey }: {
  site: SiteView; onEdit: (s: SiteView) => void; onConfigKey: (s: SiteView) => void;
}) {
  const { t } = useI18n();
  const refreshBalance = useWorkbenchStore((s) => s.refreshBalance);
  const initial = site.name.slice(0, 1).toUpperCase();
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
  return (
    <div data-testid={`site-card-${site.id}`} className="panel flex flex-col gap-3 p-4 transition-colors hover:border-primary">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {site.iconUrl?.startsWith('data:image/')
            ? (
              // eslint-disable-next-line @next/next/no-img-element -- 用户自定义远程图标，不适合 next/image remotePatterns
              <img src={site.iconUrl} alt="" className="h-8 w-8 rounded-[6px] border border-divider object-cover" referrerPolicy="no-referrer" />
            )
            : (
              <div className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-primary/10 font-heading text-sm font-bold text-primary">{initial}</div>
            )}
          <div className="min-w-0">
            <div className="truncate font-heading text-sm font-semibold text-heading">{site.name}</div>
            <div className="text-xs text-muted">{categoryLabel(site.category)}</div>
          </div>
        </div>
        <span className="shrink-0 text-xs text-muted">{site.isBuiltin ? t('common.builtin') : ''}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-divider pt-3">
        <BalanceBadge currentKey={site.currentKey} />
        <div className="flex gap-1.5">
          <button onClick={() => window.open(site.url, '_blank', 'noopener')} className="btn btn-primary px-2 py-1 text-xs">{t('common.open')}</button>
          {site.currentKey
            ? (
              <button
                onClick={() => void refreshBalance(site.currentKey!.id)}
                className="btn btn-ghost px-2 py-1 text-xs"
              >
                {t('common.refresh')}
              </button>
            )
            : (
              <button onClick={() => onConfigKey(site)} className="btn btn-ghost px-2 py-1 text-xs">{t('common.configure')}</button>
            )}
          <button onClick={() => onEdit(site)} className="btn btn-ghost px-2 py-1 text-xs">{t('common.edit')}</button>
        </div>
      </div>
    </div>
  );
}
