'use client';

import { useI18n } from '@/lib/i18n';

type Skill = {
  id: string;
  name: string;
  description: string;
  platforms: { name: string; enabled: boolean; status: string }[];
};

export function SkillRow({ skill }: { skill: Skill }) {
  const { t } = useI18n();
  async function handleDelete() {
    if (!window.confirm(t('registry.deleteConfirm', { name: skill.name }))) return;
    await fetch(`/api/registry/skills/${skill.id}`, { method: 'DELETE' });
    window.location.reload();
  }

  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <div className="font-heading text-sm font-semibold text-heading">{skill.name}</div>
        <div className="mt-0.5 text-sm text-muted">{skill.description}</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {skill.platforms.map((p) => (
            <span
              key={p.name}
              data-testid={`badge-${p.name}-${skill.id}`}
              className={
                p.status === 'linked'
                  ? 'data rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] text-primary'
                  : p.status === 'conflict'
                    ? 'data rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] text-accent'
                    : 'data rounded-full border border-card-border bg-background px-2 py-0.5 text-[11px] text-muted'
              }
            >
              {p.name}: {p.status === 'none' ? t('registry.notSynced') : p.status}
            </span>
          ))}
        </div>
      </div>
      <button onClick={handleDelete} className="btn btn-danger shrink-0 px-2.5 py-1 text-xs" data-testid={`delete-${skill.id}`}>
        {t('common.delete')}
      </button>
    </li>
  );
}
