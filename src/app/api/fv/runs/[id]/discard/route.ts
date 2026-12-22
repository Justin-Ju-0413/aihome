import { NextResponse } from 'next/server';
import { handleRouteError } from '@/lib/api-response';
import { ensureFvInit } from '@/lib/fv/init';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { discardChanges } from '@/lib/fv/changes';
import { assertWritable } from '@/lib/readonly';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireConsoleOrigin(request);
    await assertWritable();
    ensureFvInit();
    const { id } = await params;
    return NextResponse.json(discardChanges(id));
  } catch (err) {
    return handleRouteError(err, 'Could not process this preview.');
  }
}
