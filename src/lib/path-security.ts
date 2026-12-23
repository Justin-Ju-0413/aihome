import { lstat, realpath, stat } from 'fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'path';

/**
 * Whether `targetPath` resolves to a location within one of the configured
 * workspace `rootPaths`. Uses platform-aware lexical resolution to block `..`
 * traversal on both Windows and POSIX.
 */
export function isPathWithinWorkspace(
  targetPath: string,
  rootPaths: string[]
): boolean {
  const resolved = resolve(targetPath);
  return rootPaths.some((root) => {
    const rel = relative(resolve(root), resolved);
    return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
  });
}

/** 路径是否恰为某个 workspace 根目录（用于拒绝"删 agent 目录"误删整个工作区根） */
export function isWorkspaceRootPath(targetPath: string, rootPaths: string[]): boolean {
  const resolved = resolve(targetPath);
  return rootPaths.some((root) => resolve(root) === resolved);
}

async function existingWorkspaceRoots(rootPaths: string[]): Promise<string[]> {
  const roots = await Promise.all(rootPaths.map((root) => realpath(root).catch(() => null)));
  return roots.filter((root): root is string => root !== null);
}

/** Resolve symlinks before authorizing an existing path. */
export async function isExistingPathWithinWorkspace(
  targetPath: string,
  rootPaths: string[]
): Promise<boolean> {
  try {
    const [target, roots] = await Promise.all([
      realpath(targetPath),
      existingWorkspaceRoots(rootPaths),
    ]);
    return isPathWithinWorkspace(target, roots);
  } catch {
    return false;
  }
}

/**
 * Authorize a new path by resolving its nearest existing ancestor first.
 * Directories that do not exist yet cannot be symlinks, so authorizing the
 * resolved ancestor plus the lexical remainder is safe and still lets callers
 * create nested directories after the check. A nearest existing ancestor that
 * resolves outside the workspace (e.g. a symlink or junction escape) is
 * rejected even when descendant directories are still missing.
 */
export async function isNewPathWithinWorkspace(
  targetPath: string,
  rootPaths: string[]
): Promise<boolean> {
  try {
    const resolvedTarget = resolve(targetPath);
    const roots = await existingWorkspaceRoots(rootPaths);
    if (roots.length === 0) return false;

    let ancestor = dirname(resolvedTarget);
    for (;;) {
      try {
        const realAncestor = await realpath(ancestor);
        const st = await stat(realAncestor);
        if (!st.isDirectory()) return false;
        const candidate = resolve(realAncestor, relative(ancestor, resolvedTarget));
        return isPathWithinWorkspace(candidate, roots);
      } catch {
        const parent = dirname(ancestor);
        if (parent === ancestor) return false;
        ancestor = parent;
      }
    }
  } catch {
    return false;
  }
}

/**
 * Authorize a file write. Existing paths (including symlinks) must resolve
 * through realpath into the workspace; only truly new paths may fall back to
 * parent-directory resolution. This prevents the existing||new combo bypass
 * where a symlink inside the workspace pointing outside is authorized as a
 * "new" path and writeFile follows the link out of the sandbox.
 */
export async function isWritablePathWithinWorkspace(
  targetPath: string,
  rootPaths: string[]
): Promise<boolean> {
  let exists = true;
  try {
    await lstat(targetPath);
  } catch {
    exists = false;
  }
  return exists
    ? isExistingPathWithinWorkspace(targetPath, rootPaths)
    : isNewPathWithinWorkspace(targetPath, rootPaths);
}
