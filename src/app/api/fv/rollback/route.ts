import { NextRequest, NextResponse } from 'next/server';
import { assertWritable } from '@/lib/readonly';
import { ensureFvInit } from '@/lib/fv/init';
import * as agentRunner from '@/lib/fv/agent-runner';
import { emitEvent } from '@/lib/fv/events';
import { readJsonBody, jsonError, handleRouteError } from '@/lib/api-response';
import { consolePath, requireConsoleOrigin } from '@/lib/fv/workspace';

export async function POST(request: NextRequest) {
  ensureFvInit();
  try {
    requireConsoleOrigin(request);
    await assertWritable();
    const body = await readJsonBody<{ filePath?: string; diffId?: number }>(request);
    if (body.filePath) consolePath(body.filePath, { allowMissing: true });
    if (!Number.isSafeInteger(body.diffId) || !body.diffId || body.filePath !== undefined) {
      return jsonError('Select an exact version to restore.', 400, 'DIFF_ID_REQUIRED');
    }
    const physical = agentRunner.rollbackFile(body.diffId);
    emitEvent({ type: 'file:change', event: 'change', path: physical, timestamp: Date.now() });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err, 'Failed to rollback file');
  }
}
