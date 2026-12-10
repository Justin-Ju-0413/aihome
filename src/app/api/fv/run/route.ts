import { NextRequest, NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import { getConsoleProviderProfiles, launch } from '@/lib/fv/orchestrator';
import { handleRouteError, jsonError, readJsonBody } from '@/lib/api-response';
import { requireConsoleOrigin } from '@/lib/fv/workspace';

/** 一键匹配执行 */
export async function POST(request: NextRequest) {
  try {
    requireConsoleOrigin(request);
    ensureFvInit();
    const body = await readJsonBody<{
      task?: string; provider?: string; model?: string; target?: string; cwd?: string; skill?: string;
    }>(request);
    const { task, provider, model, target, cwd, skill } = body;
    if (typeof task !== 'string' || !task.trim()) return jsonError('task required', 400);
    if ([provider, model, target, cwd, skill].some((value) => value !== undefined && typeof value !== 'string')) {
      return jsonError('Invalid task options.', 400);
    }
    if (provider && !Object.hasOwn(getConsoleProviderProfiles(), provider)) return jsonError('Unknown Console provider.', 400);
    const selected = provider || (process.platform === 'win32' ? 'codex' : undefined);
    const fallbackChain = selected && process.platform === 'win32' ? [selected] : undefined;
    const result = launch({ task, provider: selected, model, target, cwd, skill, fallbackChain });
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err, 'Failed to run task');
  }
}
