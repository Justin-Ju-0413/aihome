'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { SkillMatrix } from '@/components/registry/SkillMatrix';
import { RegistryPanel } from '@/components/registry/RegistryPanel';
import { SyncPanel } from '@/components/sync/SyncPanel';
import { useI18n } from '@/lib/i18n';
import { useText } from '@/components/center/common';
import { cn } from '@/lib/utils';

type SkillsTab = 'matrix' | 'sync';
const TABS: Array<{ id: SkillsTab; zh: string; en: string }> = [
  { id: 'matrix', zh: '安装矩阵', en: 'Installation matrix' },
  { id: 'sync', zh: '同步', en: 'Sync' },
];

export default function SkillsPage() {
  return <Suspense><SkillsContent /></Suspense>;
}

function SkillsContent() {
  const { t } = useI18n();
  const l = useText();
  const params = useSearchParams();
  const requested: SkillsTab = params.get('tab') === 'sync' ? 'sync' : 'matrix';
  const [state, setState] = useState({ param: requested, tab: requested });
  if (state.param !== requested) setState({ param: requested, tab: requested });
  const tab = state.tab;
  const setTab = (next: SkillsTab) => setState({ param: state.param, tab: next });
  const select = (next: SkillsTab) => {
    setTab(next);
    const url = new URL(location.href);
    if (next === 'sync') url.searchParams.set('tab', 'sync'); else url.searchParams.delete('tab');
    history.replaceState(null, '', url);
  };
  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <header className="mb-6">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-heading">{t('skills.title')}</h1>
        <p className="mt-1 text-sm text-muted">
          {t('skills.description')}
        </p>
      </header>
      <nav className="center-tabs" data-testid="skills-tabs">
        {TABS.map(({ id, zh, en }) => (
          <button
            key={id}
            type="button"
            data-testid={'skills-tab-' + id}
            onClick={() => select(id)}
            className={cn(tab === id && 'current')}
            aria-current={tab === id ? 'page' : undefined}
          >
            {l(zh, en)}
          </button>
        ))}
      </nav>
      {tab === 'matrix' ? (
        <>
          <div className="mt-8"><SkillMatrix /></div>
          <div className="mt-8"><RegistryPanel /></div>
        </>
      ) : (
        <div className="mt-8"><SyncPanel /></div>
      )}
    </div>
  );
}
