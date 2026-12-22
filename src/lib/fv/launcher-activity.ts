import process from 'node:process';

// The local browser launcher owns this process-wide set. Other hosts need no
// exit interlock, and Next can bundle the runner and the routes separately.
export function trackActivity(type: 'run' | 'agent' | 'advance', id: string, active: boolean) {
  const tasks = (process as unknown as Record<symbol, Set<string> | undefined>)[Symbol.for('aihome.launcher.tasks')];
  const key = type + ':' + id;
  if (active) tasks?.add(key);
  else tasks?.delete(key);
}
