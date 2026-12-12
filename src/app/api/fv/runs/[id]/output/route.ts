import { NextRequest, NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import { stmts } from '@/lib/fv/db';
import { getRunOutput } from '@/lib/fv/orchestrator';

/** run 实时输出轮询（替代 WS 流式推送） */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  ensureFvInit();
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const cursor = parseInt(searchParams.get('cursor') || '0') || 0;
  const row=stmts.runs(id)[0];
  return NextResponse.json({ ...getRunOutput(id, cursor), reply: row?.reply??'', requested:row?.model, confirmed:row?.confirmed_model,
    tokens:row?.input_tokens==null ? null : Number(row.input_tokens)+Number(row.output_tokens) });
}
