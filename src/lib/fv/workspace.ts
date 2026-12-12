import { lstatSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { HttpError } from '@/lib/api-response';
import { isPathWithinWorkspace } from '@/lib/path-security';
import { getWorkspaceConfigSync } from '@/lib/workspace-config';
import { getValues } from './settings';

export function getConsoleRoots(): string[] {
  const { paths } = getWorkspaceConfigSync();
  const preferred = getValues()['workspace.default_dir'];
  const configured = Array.isArray(paths) ? paths : [];
  const roots = [...new Set(configured.flatMap((root) => {
    if (typeof root !== 'string' || !root.trim()) return [];
    try {
      const physical = realpathSync(root);
      return statSync(physical).isDirectory() ? [physical] : [];
    } catch {
      return [];
    }
  }))];
  if (preferred) {
    try {
      const physical = realpathSync(preferred);
      if (roots.includes(physical)) return [physical, ...roots.filter(r => r !== physical)];
    } catch { /* Ignore a stale preference. It never grants workspace access. */ }
  }
  return roots;
}

export function consolePath(
  input?: string,
  { cwd, directory, allowMissing }: { cwd?: string; directory?: boolean; allowMissing?: boolean } = {},
): string {
  const roots = getConsoleRoots();
  if (!roots.length) throw new HttpError(400, 'Configure an accessible workspace directory in Settings.', 'WORKSPACE_REQUIRED');
  if (input !== undefined && (typeof input !== 'string' || input.includes('\0'))) {
    throw new HttpError(400, 'Invalid workspace path.', 'INVALID_PATH');
  }
  const candidate = resolve(cwd || roots[0], input || '.');
  let physical: string;
  try {
    physical = realpathSync(candidate);
  } catch (err) {
    // A dangling link is an existing entry. Only an absent file may use its parent.
    const missing = (err as NodeJS.ErrnoException).code === 'ENOENT';
    if (!isPathWithinWorkspace(candidate, roots)) throw outsideWorkspace();
    if (!allowMissing || !missing) throw new HttpError(404, 'Workspace path is unavailable.', 'PATH_UNAVAILABLE');
    try {
      lstatSync(candidate);
      throw outsideWorkspace();
    } catch (statError) {
      if ((statError as NodeJS.ErrnoException).code !== 'ENOENT') throw outsideWorkspace();
    }
    try {
      const name = basename(candidate);
      if (process.platform === 'win32' && name.includes(':')) throw outsideWorkspace();
      physical = resolve(realpathSync(dirname(candidate)), name);
    } catch (parentError) {
      if (parentError instanceof HttpError) throw parentError;
      throw new HttpError(404, 'Workspace parent directory is unavailable.', 'PATH_UNAVAILABLE');
    }
  }
  if (!isPathWithinWorkspace(physical, roots)) throw outsideWorkspace();
  if (directory && !statSync(physical).isDirectory()) throw new HttpError(400, 'Choose a workspace directory.', 'DIRECTORY_REQUIRED');
  return physical;
}

function outsideWorkspace(): HttpError {
  return new HttpError(403, 'Path is outside the configured workspace.', 'OUTSIDE_WORKSPACE');
}

export function requireConsoleOrigin(request: Request): void {
  const url = new URL(request.url);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new HttpError(403, 'Use the local AIHome address.', 'INVALID_ORIGIN');
  }
  const origin = request.headers.get('origin');
  // API clients have no Origin; a browser submitting a cross-origin request does.
  if (origin && origin !== url.origin) {
    throw new HttpError(403, 'Open AIHome directly to make this change.', 'INVALID_ORIGIN');
  }
}

export function consoleTargets(target: string, cwd: string): string[] {
  return target.split(',').map((file) => file.trim()).filter(Boolean).map((file) => {
    const physical = consolePath(file, { cwd, allowMissing: true });
    if (!isPathWithinWorkspace(physical, [cwd])) throw outsideWorkspace();
    return physical;
  });
}
