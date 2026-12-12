import { NextRequest, NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import { stmts } from '@/lib/fv/db';

export async function GET(request: NextRequest) {
  ensureFvInit();
  const limit = Math.max(1, Math.min(50, Number(request.nextUrl.searchParams.get('limit')) || 20));
  const rows = stmts.runs().slice(0, limit).map(r => ({
    id: r.run_id, agentId: r.agent_id, provider: r.provider, mode: r.mode, status: r.status,
    title: String(r.description).slice(0, 160), created_at: r.created_at, cwd: r.cwd,
  }));
  // Historical FileVision rows remain available before the first new run.
  return NextResponse.json(rows.length ? rows : stmts.listHistory(limit));
}
