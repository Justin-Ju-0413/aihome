import { NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import { disconnectWorkBuddy, workBuddyStatus } from '@/lib/fv/workbuddy';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { handleRouteError } from '@/lib/api-response';

export async function GET(request: Request) {
  try {
    requireConsoleOrigin(request);
    ensureFvInit();
    return NextResponse.json({ status: await workBuddyStatus() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return handleRouteError(err, 'Failed to check WorkBuddy authorization');
  }
}

export async function DELETE(request: Request) {
  try {
    requireConsoleOrigin(request);
    ensureFvInit();
    disconnectWorkBuddy();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err, 'Failed to disconnect WorkBuddy');
  }
}
