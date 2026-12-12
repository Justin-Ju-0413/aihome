import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { HttpError,jsonError } from '@/lib/api-response';
import { NextRequest, NextResponse } from 'next/server';
import { getStatus } from '@/lib/vault';

export async function GET(_request: NextRequest) {
  try {
    requireConsoleOrigin(_request);
    return NextResponse.json(getStatus());
  } catch (e) {
    if(e instanceof HttpError)return jsonError(e.message,e.status);
    return NextResponse.json({ error: 'vault 文件损坏或密码错误' }, { status: 500 });
  }
}