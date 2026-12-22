import { NextRequest, NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import { readFileContent } from '@/lib/fv/file-scanner';
import { consolePath } from '@/lib/fv/workspace';
import { handleRouteError } from '@/lib/api-response';

export async function GET(request: NextRequest) {
  ensureFvInit();
  const { searchParams } = new URL(request.url);
  const filePath = searchParams.get('path');
  if (!filePath) return NextResponse.json({ error: 'path required' }, { status: 400 });
  try {
    return NextResponse.json(readFileContent(consolePath(filePath)));
  } catch (err) {
    return handleRouteError(err, 'Failed to read workspace file');
  }
}
