import { homedir } from 'os';
import { join } from 'path';

/**
 * Expand path with home directory and environment variables
 * Supports: ~, %APPDATA%, %USERPROFILE%, %LOCALAPPDATA%
 */
export function expandPath(path: string): string {
  if (!path) return path;

  // Handle ~ for home directory
  if (path.startsWith('~/') || path === '~') {
    return path.replace(/^~/, homedir());
  }

  // Handle Windows environment variables
  if (process.platform === 'win32') {
    path = path.replace(/%APPDATA%/gi, process.env.APPDATA || '');
    path = path.replace(/%USERPROFILE%/gi, process.env.USERPROFILE || '');
    path = path.replace(/%LOCALAPPDATA%/gi, process.env.LOCALAPPDATA || '');
  }

  // Handle $HOME on Unix-like systems
  if (path.includes('$HOME')) {
    path = path.replace(/\$HOME/g, homedir());
  }

  return path;
}

/**
 * Get platform-specific config paths for an IDE
 */
export function getPlatformPaths(basePaths: {
  win?: string;
  mac?: string;
  linux?: string;
}): string[] {
  const platform = process.platform;
  const paths: string[] = [];

  if (platform === 'win32' && basePaths.win) {
    paths.push(expandPath(basePaths.win));
  } else if (platform === 'darwin' && basePaths.mac) {
    paths.push(expandPath(basePaths.mac));
  } else if (platform === 'linux' && basePaths.linux) {
    paths.push(expandPath(basePaths.linux));
  }

  return paths;
}

/**
 * Find first existing path from a list
 */
export async function findFirstExisting(paths: string[]): Promise<string | null> {
  const { access } = await import('fs/promises');
  const { constants } = await import('fs');

  for (const path of paths) {
    try {
      await access(path, constants.R_OK);
      return path;
    } catch {
      // Path doesn't exist or not readable, try next
    }
  }

  return null;
}
