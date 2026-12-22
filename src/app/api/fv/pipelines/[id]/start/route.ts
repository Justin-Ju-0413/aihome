import { NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import * as agentRunner from '@/lib/fv/agent-runner';
import { handleRouteError } from '@/lib/api-response';
import { requireConsoleOrigin } from '@/lib/fv/workspace';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    requireConsoleOrigin(request);
    ensureFvInit();
    agentRunner.startPipeline(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err, 'Failed to start pipeline');
  }
}
