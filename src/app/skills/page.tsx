'use client';

import { SkillMatrix } from '@/components/registry/SkillMatrix';
import { RegistryPanel } from '@/components/registry/RegistryPanel';
import { useI18n } from '@/lib/i18n';

export default function SkillsPage() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <header className="mb-6">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-heading">{t('skills.title')}</h1>
        <p className="mt-1 text-sm text-muted">
          {t('skills.description')}
        </p>
      </header>
      <div className="mt-8"><SkillMatrix /></div>
      <div className="mt-8"><RegistryPanel /></div>
    </div>
  );
}
