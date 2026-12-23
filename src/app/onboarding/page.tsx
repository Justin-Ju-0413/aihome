'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Sparkles,
  FolderOpen,
  ScanSearch,
  Save,
  Check,
  ChevronLeft,
  ArrowRight,
  Gem,
} from 'lucide-react';
import { toast } from 'sonner';
import { useI18n, type DictKey } from '@/lib/i18n';

type PreviewResult = {
  count: number;
  agents: Array<{ id: string; name: string; type: string }>;
  errors: string[];
};

export default function OnboardingPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [step, setStep] = useState(1);
  const [pathsText, setPathsText] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PreviewResult | null>(null);

  function parsePaths(): string[] {
    return pathsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  async function handlePreview() {
    const paths = parsePaths();
    if (paths.length === 0) {
      toast.error(t('onboarding.noPathsError'));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/workspace/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths }),
      });
      const data = await res.json();
      if (res.ok === false) throw new Error(data.error);
      setPreview(data);
      setStep(3);
    } catch (e) {
      toast.error(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    const paths = parsePaths();
    setBusy(true);
    try {
      const res = await fetch('/api/workspace', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths }),
      });
      if (res.ok === false) throw new Error(t('onboarding.saveFailed'));
      toast.success(t('onboarding.saveSuccess'));
      router.push('/agents?view=board');
    } catch {
      toast.error(t('onboarding.saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  const steps: Array<{ key: DictKey }> = [
    { key: 'onboarding.stepChooseDir' },
    { key: 'onboarding.stepPreview' },
    { key: 'onboarding.stepSave' },
  ];

  const inputCls =
    'field w-full px-3 py-2.5 font-mono text-sm placeholder:text-muted';

  const ghostBtnCls =
    'btn btn-ghost';

  const primaryBtnCls =
    'btn btn-primary px-5 py-2';

  return (
    <div className="flex min-h-[70svh] items-center justify-center px-6 py-10">
      {/* 主卡片 */}
      <div className="w-full max-w-xl onb-fade-up">
        <div className="panel p-6 sm:p-8">
          {/* 头部 */}
          <header className="mb-7">
            <div className="mb-3 flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-primary text-on-primary">
                <Sparkles className="h-4 w-4" />
              </span>
              <span className="kicker">{t('onboarding.kicker')}</span>
            </div>
            <h1 className="font-heading text-2xl font-bold tracking-tight text-heading sm:text-3xl">
              {t('onboarding.welcome')}
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
              {t('onboarding.intro')}
            </p>
          </header>

          {/* 步骤指示器 */}
          <div className="mb-7">
            <ol className="flex items-center">
              {steps.map((s, i) => {
                const active = step >= i + 1;
                const done = step > i + 1;
                return (
                  <li key={s.key} className="flex flex-1 items-center last:flex-none">
                    <div className="flex flex-col items-center">
                      <span
                        className={`data flex h-8 w-8 items-center justify-center rounded-full border text-xs font-medium transition-colors ${
                          active
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-card-border bg-card text-muted'
                        }`}
                      >
                        {done ? <Check className="h-4 w-4" /> : i + 1}
                      </span>
                      <span
                        className={`mt-1.5 max-w-[4.5rem] text-center text-[11px] font-medium leading-tight ${
                          active ? 'text-primary' : 'text-muted'
                        }`}
                      >
                        {t(s.key)}
                      </span>
                    </div>
                    {i < steps.length - 1 && (
                      <div
                        className={`mx-2 mb-5 h-px flex-1 transition-colors ${
                          done ? 'bg-primary' : 'bg-divider'
                        }`}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          {/* 步骤内容 */}
          <div className="panel-inset p-5">
            {step === 1 && (
              <div className="space-y-4">
                <label className="block text-sm font-medium text-text-body">
                  {t('onboarding.workspaceDirLabel')}
                </label>
                <textarea
                  value={pathsText}
                  onChange={(e) => setPathsText(e.target.value)}
                  rows={4}
                  data-testid="onboarding-paths"
                  placeholder={'/Users/me/agents\n/Users/me/skills'}
                  className={inputCls}
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setStep(2)}
                    disabled={parsePaths().length === 0}
                    data-testid="onboarding-next"
                    className={primaryBtnCls}
                  >
                    {t('common.next')} <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <ul className="panel divide-y divide-divider overflow-hidden">
                  {parsePaths().map((p) => (
                    <li
                      key={p}
                      className="flex items-center gap-2 px-4 py-3 font-mono text-sm text-text-body"
                    >
                      <FolderOpen className="h-4 w-4 shrink-0 text-secondary" /> {p}
                    </li>
                  ))}
                </ul>
                <div className="flex justify-between gap-2">
                  <button onClick={() => setStep(1)} className={ghostBtnCls}>
                    <ChevronLeft className="h-4 w-4" /> {t('common.back')}
                  </button>
                  <button
                    onClick={handlePreview}
                    disabled={busy}
                    data-testid="onboarding-preview"
                    className={primaryBtnCls}
                  >
                    <ScanSearch className="h-4 w-4" /> {busy ? '···' : t('onboarding.stepPreview')}
                  </button>
                </div>
              </div>
            )}

            {step === 3 && preview && (
              <div className="space-y-4">
                <div className="panel p-4 text-sm">
                  <p className="flex items-center gap-2 font-semibold text-heading" data-testid="onboarding-count">
                    <Gem className="h-4 w-4 text-secondary" />
                    {t('onboarding.foundCount', { n: preview.count })}
                  </p>

                  {preview.agents.length > 0 && (
                    <ul className="mt-3 max-h-44 space-y-1 overflow-auto pr-1 text-xs text-muted">
                      {preview.agents.map((a) => (
                        <li
                          key={a.id}
                          className="flex items-center gap-2 rounded-md px-2 py-1 font-mono hover:bg-primary/5"
                        >
                          <span
                            className={`inline-flex h-4 items-center rounded-full px-1.5 text-[10px] font-semibold uppercase tracking-wide ${
                              a.type === 'skill' ? 'bg-secondary/15 text-secondary' : 'bg-primary/15 text-primary'
                            }`}
                          >
                            {a.type}
                          </span>
                          {a.name}
                        </li>
                      ))}
                    </ul>
                  )}

                  {preview.errors.length > 0 && (
                    <ul className="mt-3 space-y-1 text-xs text-accent">
                      {preview.errors.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex justify-between gap-2">
                  <button onClick={() => setStep(2)} className={ghostBtnCls}>
                    <ChevronLeft className="h-4 w-4" /> {t('common.back')}
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={busy}
                    data-testid="onboarding-save"
                    className={primaryBtnCls}
                  >
                    <Save className="h-4 w-4" /> {t('common.saveWorkspace')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="mt-5 text-center text-xs text-muted">AIHome · local-first agent workspace</p>
      </div>
    </div>
  );
}
