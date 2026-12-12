import { NextResponse } from 'next/server';
import { overview } from '@/lib/center/overview';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { handleRouteError } from '@/lib/api-response';

export async function GET(request: Request) {
  try {
    requireConsoleOrigin(request);
    return NextResponse.json(await overview(), { headers: { 'Cache-Control':'no-store' } });
  } catch(err) { return handleRouteError(err, 'Overview unavailable'); }
}
