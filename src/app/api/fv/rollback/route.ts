import { NextRequest, NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import * as agentRunner from '@/lib/fv/agent-runner';
import { emitEvent } from '@/lib/fv/events';
import { readJsonBody, jsonError, handleRouteError } from '@/lib/api-response';
import { consolePath, requireConsoleOrigin } from '@/lib/fv/workspace';

export async function POST(request: NextRequest) {
  ensureFvInit();
  try {
    requireConsoleOrigin(request);
    const body = await readJsonBody<{ filePath?: string }>(request);
    const { filePath } = body;
    if (!filePath) return jsonError('filePath required', 400, 'FILE_PATH_REQUIRED');
    const physical = consolePath(filePath, { allowMissing: true });
    const ok = agentRunner.rollbackFile(physical);
    if (ok) emitEvent({ type: 'file:change', event: 'change', path: physical, timestamp: Date.now() });
    return NextResponse.json({ ok });
  } catch (err) {
    return handleRouteError(err, 'Failed to rollback file');
  }
}
