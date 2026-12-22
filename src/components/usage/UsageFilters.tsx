'use client';

import { RefreshCw } from 'lucide-react';
import { USAGE_RANGES, type UsageRange } from '@/lib/usage/aggregate';
import { useI18n } from '@/lib/i18n';

export const SOURCE_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'cc-switch', label: 'CC Switch' },
  { id: 'claude', label: 'Claude' },
  { id: 'codex', label: 'Codex' },
  { id: 'opencode', label: 'opencode' },
  { id: 'hermes', label: 'hermes' },
  { id: 'openclaw', label: 'openclaw' },
  { id: 'zcode', label: 'zcode' },
  { id: 'dsh', label: 'dsh' },
];

interface Props {
  source: string;
  range: UsageRange;
  onSourceChange: (s: string) => void;
  onRangeChange: (r: UsageRange) => void;
  onRescan: () => void;
  rescanning: boolean;
}

export function UsageFilters({ source, range, onSourceChange, onRangeChange, onRescan, rescanning }: Props) {
  const { t } = useI18n();
  return (
    <div className="panel mb-5 flex flex-wrap items-center gap-3 p-3">
      <div className="flex flex-wrap gap-1.5">
        {SOURCE_OPTIONS.map((s) => (
          <button
            key={s.id}
            data-testid={`usage-source-${s.id}`}
            onClick={() => onSourceChange(s.id)}
            className={`btn px-3 py-1.5 text-sm ${
              source === s.id ? 'btn-primary' : 'btn-ghost'
            }`}
          >
            {s.id === 'all' ? t('usage.filterAll') : s.label}
          </button>
        ))}
      </div>
      <div className="flex gap-1">
        {USAGE_RANGES.map((r) => (
          <button
            key={r}
            data-testid={`usage-range-${r}`}
            onClick={() => onRangeChange(r)}
            className={`btn data px-2.5 py-1.5 text-xs ${
              range === r ? 'btn-primary' : 'btn-ghost'
            }`}
          >
            {r}
          </button>
        ))}
      </div>
      <button
        data-testid="usage-rescan"
        onClick={onRescan}
        disabled={rescanning}
        className="btn btn-ghost ml-auto px-3 py-1.5 text-sm"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${rescanning ? 'animate-spin' : ''}`} />
        {rescanning ? t('usage.scanning') : t('usage.rescan')}
      </button>
    </div>
  );
}
