import { NextRequest, NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import { scanDirectory } from '@/lib/fv/file-scanner';
import { ensureWatcher } from '@/lib/fv/file-watcher';
import { consolePath, getConsoleRoots } from '@/lib/fv/workspace';
import { handleRouteError } from '@/lib/api-response';

/** 文件树扫描（首次请求时惰性启动 chokidar 监听） */
export async function GET(request: NextRequest) {
  try {
    ensureFvInit();
    const dir = consolePath(request.nextUrl.searchParams.get('dir') ?? undefined, { directory: true });
    const tree = scanDirectory(dir);
    ensureWatcher(dir);
    return NextResponse.json({ root: dir, tree, roots: getConsoleRoots() });
  } catch (err) {
    return handleRouteError(err, 'Failed to scan workspace');
  }
}
