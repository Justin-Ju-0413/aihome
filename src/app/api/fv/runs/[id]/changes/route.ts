import { NextResponse } from 'next/server';
import { handleRouteError } from '@/lib/api-response';
import { ensureFvInit } from '@/lib/fv/init';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { getChanges } from '@/lib/fv/changes';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireConsoleOrigin(request);
    ensureFvInit();
    const { id } = await params;
    return NextResponse.json(getChanges(id));
  } catch (err) {
    return handleRouteError(err, 'Could not process this preview.');
  }
}
