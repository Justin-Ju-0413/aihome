'use client';

import type { SyncConflict } from '@/lib/sync/engine';
import { useI18n } from '@/lib/i18n';

export function ConflictsList({ conflicts }: { conflicts: SyncConflict[] }) {
  const { t } = useI18n();
  if (conflicts.length === 0) {
    return (
      <section>
        <h2 className="mb-3 font-heading text-lg font-bold tracking-tight text-heading">{t('sync.conflict.title')}</h2>
        <p className="panel-inset px-4 py-5 text-sm text-muted">{t('sync.conflict.none')}</p>
      </section>
    );
  }
  return (
    <section>
      <h2 className="mb-3 font-heading text-lg font-bold tracking-tight text-heading">{t('sync.conflict.titleWithCount', { count: conflicts.length })}</h2>
      <div className="panel overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-card-border text-left">
            <tr>
              <th className="kicker px-4 py-2.5 font-medium">{t('common.skill')}</th>
              <th className="kicker px-4 py-2.5 font-medium">{t('common.version')}</th>
              <th className="kicker px-4 py-2.5 font-medium">{t('sync.conflict.sourceEndpoint')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider">
            {conflicts.map((c) => (
              <tr key={c.name}>
                <td className="px-4 py-2.5 font-medium text-heading">{c.name}</td>
                <td className="data px-4 py-2.5 text-xs text-muted">{c.versions.join(' · ')}</td>
                <td className="data px-4 py-2.5 text-xs text-text-body">{c.endpoint}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
