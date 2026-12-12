import { getSettings } from './crud';
import { refreshAllBalances } from './service';

const g = globalThis as { __workbenchTimer?: NodeJS.Timeout; __intervalMs?:number };

export function ensureAutoRefresh(): void {
  const { autoRefreshEnabled, refreshIntervalMin } = getSettings();
  if (!autoRefreshEnabled) {
    if (g.__workbenchTimer) {
      clearInterval(g.__workbenchTimer);
      g.__workbenchTimer = undefined;
    }
    return;
  }
  const intervalMs = Math.max(1,Math.min(refreshIntervalMin,1440)) * 60_000;
  if (g.__workbenchTimer && g.__intervalMs === intervalMs) return;
  if (g.__workbenchTimer) clearInterval(g.__workbenchTimer);
  g.__intervalMs=intervalMs;
  g.__workbenchTimer = setInterval(() => {
    void refreshAllBalances().catch(()=>console.warn('Balance refresh unavailable'));
  }, intervalMs);
}
