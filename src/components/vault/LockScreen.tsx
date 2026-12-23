'use client';

import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

export interface VaultStatus {
  locked: boolean;
  firstTime: boolean;
  providers: Array<{
    id: string; name: string; baseUrl: string; model: string;
    createdAt: string; lastUsedAt?: string; apiKeyMasked: string;
  }>;
  tools: Array<{
    id: string; label: string; revision?:string;files?:string[];
    activeProviderId: string | null; activeProviderName: string | null;
    fileState: string; conflictDetail?: string; stale: boolean;
  }>;
}

export async function vaultFetch(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  return res;
}

export function LockScreen({ firstTime, onUnlocked }: { firstTime: boolean; onUnlocked: () => void }) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await vaultFetch('/api/vault/unlock', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        onUnlocked();
      } else {
        const body = (await res.json()) as { error?: string };
        setError(body.error ?? (res.status === 401 ? t('vault.error.wrongPassword') : t('vault.error.operationFailed')));
      }
    } catch {
      setError(t('vault.toast.network'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6 py-12">
      <form
        data-testid="vault-lock-form"
        onSubmit={submit}
        className="panel w-full max-w-sm p-6 md:p-8"
      >
        <header className="mb-6">
          <span className="mb-4 flex h-9 w-9 items-center justify-center rounded-[6px] border border-card-border bg-background text-primary">
            <KeyRound className="h-4 w-4" />
          </span>
          <h1 className="font-heading text-xl font-bold tracking-tight text-heading">{t('vault.appTitle')}</h1>
          <p className="mt-1 text-sm text-muted">{firstTime ? t('vault.setPassword') : t('vault.enterPassword')}</p>
        </header>
        <input
          data-testid="vault-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t('vault.masterPassword')}
          className="field mb-4 w-full px-3 py-2 text-sm placeholder:text-muted"
        />
        {error && <p className="mb-3 text-sm text-accent">{error}</p>}
        <button
          data-testid="vault-unlock-btn"
          type="submit"
          disabled={busy || password.length < 8}
          className="btn btn-primary w-full py-2"
        >
          {firstTime ? t('vault.createAndUnlock') : t('vault.unlock')}
        </button>
      </form>
    </div>
  );
}