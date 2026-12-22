'use client';

import { useCallback, useEffect, useState } from 'react';
import { request } from '@/components/center/common';
import { mutate } from 'swr';
import { SkillRow } from './SkillRow';
import { useI18n } from '@/lib/i18n';

type Skill = {
  id: string;
  name: string;
  description: string;
  platforms: { name: string; enabled: boolean; status: string }[];
};
type DoctorIssue = { skill: string; platform: string; type: string; detail: string; fixed?: boolean };

export function RegistryPanel() {
  const { t,lang } = useI18n();
  const [plan,setPlan]=useState<Array<{platform:string;skillId:string;status:string;detail:string}>|null>(null);
  const [enabled,setEnabled]=useState<string[]>([]);
  const platforms=['codex','opencode','claude-code','workbuddy','hermes'];
  const [skills, setSkills] = useState<Skill[]>([]);
  const [issues, setIssues] = useState<DoctorIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/registry/skills');
      const data = await res.json();
      if(!res.ok)throw new Error(data.error);
      setEnabled(data.platforms.filter((p:{enabled:number})=>p.enabled).map((p:{name:string})=>p.name));
      setSkills(data.skills??[]);
      void mutate('/api/registry/matrix');
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch registry on mount
    void refresh();
  }, [refresh]);

  async function runSync(dryRun = false) {
    setBusy(true);
    try {
      const res = await fetch(`/api/registry/sync${dryRun ? '?dryRun=true' : ''}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const result=await res.json();
      if(!res.ok)throw new Error(result.error);
      setPlan(result.results);
      if(!dryRun)await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function runDoctor(fix = false) {
    setBusy(true);
    try {
      const res = await fetch(fix ? '/api/registry/doctor/fix' : '/api/registry/doctor', {
        method: fix ? 'POST' : 'GET',
      });
      const data = await res.json();
      setIssues(data.issues ?? []);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    const name = window.prompt(t('registry.importNamePrompt'));
    if (!name) return;
    const sourcePath = window.prompt(t('registry.importSourcePrompt'));
    if (!sourcePath) return;
    try {
      const response=await fetch('/api/registry/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, sourcePath }),
      });
      if(!response.ok)throw new Error((await response.json()).error);
      setPlan(null);
      await refresh();
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="font-heading font-semibold text-lg">{lang==='zh'?'注册表与分发目标':'Registry and destinations'}</h2>
      <div className="flex flex-wrap gap-4">{platforms.map(name=><label key={name} className="inline-flex gap-2 items-center"><input type="checkbox" checked={enabled.includes(name)} disabled={busy} onChange={async e=>{
        setBusy(true);setPlan(null);
        try{await request('/api/registry/platforms',{name,enabled:e.target.checked},'PUT');await refresh()}
        catch(e){setError((e as Error).message)}finally{setBusy(false)}
      }}/>{name}</label>)}</div>
      {plan&&<div className="confirmation">{plan.length?plan.map(i=><p className="break-all" key={i.platform+i.skillId}>{i.skillId} → {i.platform} · {i.status} · {i.detail}</p>):(lang==='zh'?'没有可同步的项目':'Nothing to sync')}</div>}
      {error && <div className="panel-inset border-l-2 border-l-red-500 px-3 py-2 text-sm text-red-500">{error}</div>}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => runSync()} disabled={busy || !plan?.some(item=>item.status==='synced'&&item.detail.startsWith('[dry-run]'))} data-testid="registry-sync" className="btn btn-primary px-3 py-1.5 text-sm disabled:opacity-50">
          {t('common.syncAll')}
        </button>
        <button onClick={() => runSync(true)} disabled={busy} data-testid="registry-sync-dryrun" className="btn btn-ghost px-3 py-1.5 text-sm">
          {t('common.dryRun')}
        </button>
        <button onClick={() => runDoctor(false)} disabled={busy} data-testid="registry-doctor" className="btn btn-ghost px-3 py-1.5 text-sm">
          {t('common.healthCheck')}
        </button>
        <button onClick={() => runDoctor(true)} disabled={busy} data-testid="registry-doctor-fix" className="btn btn-ghost px-3 py-1.5 text-sm">
          {t('common.fix')}
        </button>
        <button onClick={handleImport} disabled={busy} data-testid="registry-import" className="btn btn-ghost px-3 py-1.5 text-sm">
          {t('common.import')}
        </button>
      </div>

      {issues.length > 0 && (
        <ul data-testid="registry-issues" className="panel-inset border-l-2 border-l-accent space-y-1 p-3 text-xs text-amber-600">
          {issues.map((i, idx) => (
            <li key={idx} className="data">
              [{i.type}] {i.skill}/{i.platform} — {i.detail}
              {i.fixed ? t('registry.fixed') : ''}
            </li>
          ))}
        </ul>
      )}

      <ul className="panel divide-y divide-divider overflow-hidden">
        {skills.map((s) => (
          <SkillRow key={s.id} skill={s} />
        ))}
        {skills.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">{t('registry.empty')}</li>}
      </ul>
    </div>
  );
}
