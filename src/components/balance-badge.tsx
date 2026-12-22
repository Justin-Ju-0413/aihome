'use client';
import { balanceViewFromKey } from '@/lib/balance-view';
import type { CurrentKeyView } from '@/stores/workbench-store';

const STYLE: Record<string, string> = {
  ok: 'bg-primary/15 text-primary',
  invalid: 'bg-accent/15 text-accent',
  unsupported: 'bg-divider text-muted',
  never: 'bg-divider text-muted',
  network: 'bg-divider text-muted',
  rate_limited: 'bg-accent/15 text-accent',
  timeout: 'bg-divider text-muted',
  error: 'bg-divider text-muted',
};

export default function BalanceBadge({ currentKey }: { currentKey: CurrentKeyView | null }) {
  const view = balanceViewFromKey(currentKey);
  return (
    <span
      data-testid={`balance-${view.status}`}
      className={`data inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STYLE[view.status] ?? ''}`}
      title={view.detail}
    >
      {view.text}
    </span>
  );
}
