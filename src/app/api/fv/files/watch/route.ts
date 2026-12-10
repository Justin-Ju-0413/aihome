import { NextRequest, NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import { watchFile } from '@/lib/fv/file-scanner';
import { consolePath, requireConsoleOrigin } from '@/lib/fv/workspace';
import { handleRouteError, readJsonBody } from '@/lib/api-response';

export async function POST(request: NextRequest) {
  ensureFvInit();
  try {
    requireConsoleOrigin(request);
    const body = await readJsonBody<{ path?: string; agentIds?: string[] }>(request);
    const { path: filePath, agentIds } = body;
    if (!filePath) return NextResponse.json({ error: 'path required' }, { status: 400 });
    watchFile(consolePath(filePath), Array.isArray(agentIds) ? agentIds : []);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err, 'Failed to watch file');
  }
}
