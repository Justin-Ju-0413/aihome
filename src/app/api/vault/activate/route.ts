import { NextRequest, NextResponse } from 'next/server';
import { activateTool } from '@/lib/vault';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { assertWritable } from '@/lib/readonly';
import { handleRouteError } from '@/lib/api-response';
import { checkBinding } from '@/lib/vault/revision';
import { touchSession } from '@/lib/vault/store';
import type { ToolId } from '@/lib/vault/store';

const TOOLS: ToolId[] = ['claude-code', 'codex', 'opencode'];

export async function POST(request: NextRequest) {
  try {
    requireConsoleOrigin(request);
    await assertWritable();
    touchSession();
    const { revision, tool, providerId } = (await request.json()) as { revision?:string; tool?: string; providerId?: string };
    if (!tool || !TOOLS.includes(tool as ToolId)) {
      return NextResponse.json({ error: 'unknown tool' }, { status: 400 });
    }
    checkBinding(tool as ToolId,revision);
    const result = activateTool(tool as ToolId, providerId ?? '');
    if (!result.ok) {
      return NextResponse.json(
        { error: (result as { error?: string }).error ?? 'bad request', conflictDetail: (result as { conflictDetail?: string }).conflictDetail },
        { status: (result as { status?: number }).status ?? 400 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) { return handleRouteError(err,'Vault request failed'); }
}