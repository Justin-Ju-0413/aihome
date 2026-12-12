import { NextRequest, NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import { getConsoleProviderProfiles, launch } from '@/lib/fv/orchestrator';
import { handleRouteError, jsonError, readJsonBody } from '@/lib/api-response';
import { assertWritable } from '@/lib/readonly';
import { requireConsoleOrigin } from '@/lib/fv/workspace';

/** 一键匹配执行 */
export async function POST(request: NextRequest) {
  try {
    requireConsoleOrigin(request);
    ensureFvInit();
    const body = await readJsonBody<{
      account?: string; mode?: string; task?: string; provider?: string; model?: string; target?: string; cwd?: string; skill?: string;
    }>(request);
    const { task, provider, model, target, cwd, skill } = body;
    if (typeof task !== 'string' || !task.trim()) return jsonError('task required', 400);
    if ([provider, model, target, cwd, skill].some((value) => value !== undefined && typeof value !== 'string')) {
      return jsonError('Invalid task options.', 400);
    }
    if (provider && !Object.hasOwn(getConsoleProviderProfiles(), provider)) return jsonError('Unknown Console provider.', 400);
    const selected = provider || (process.platform === 'win32' ? 'codex' : undefined);
    if (body.mode !== undefined && (!['read-only', 'preview'].includes(body.mode) || selected !== 'codex')) {
      return jsonError('Unsupported execution mode.', 400);
    }
    if ((selected === 'codex'||selected === 'claude') && model && !/^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,127}$/.test(model)) return jsonError('Invalid model.', 400);
    if (selected === 'opencode') {
      await assertWritable();
      if (!model || !/^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,127}$/.test(model)) return jsonError('OpenCode needs an explicit model.',400);
    }
    if (body.account !== undefined && (typeof body.account !== 'string' || !selected || !['codex','opencode'].includes(selected) || !model))
      return jsonError('Select an account-compatible tool and model.',400);
    const fallbackChain = selected ? [selected] : undefined;
    const mode = body.mode === 'preview' ? 'preview' : undefined;
    if (mode) await assertWritable();
    const result = launch({ account:body.account, mode, task, provider: selected, model, target, cwd, skill, fallbackChain });
    return NextResponse.json(result);
  } catch (err) {
    return handleRouteError(err, 'Failed to run task');
  }
}
