import { NextRequest, NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import { stmts } from '@/lib/fv/db';

export async function GET(request: NextRequest) {
  ensureFvInit();
  const limit = Math.max(1, Math.min(50, Math.trunc(Number(request.nextUrl.searchParams.get('limit'))) || 20));
  const rows = stmts.runs().slice(0, limit).map(r => ({
    id: r.run_id, model:r.model,agentId: r.agent_id, provider: r.provider, mode: r.mode, status: r.status,
    title: String(r.description).slice(0, 160), created_at: r.created_at, cwd: r.cwd,
  }));
  // Historical FileVision rows remain available before the first new run.
  if (!rows.length) return NextResponse.json(stmts.listHistory(limit));
  const mixed = [...rows, ...stmts.hermesLaunches(limit)]
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return NextResponse.json(mixed.slice(0, limit));
}
