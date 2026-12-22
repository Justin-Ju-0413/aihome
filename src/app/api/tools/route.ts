import { NextResponse } from 'next/server';
import { discover } from '@/lib/center/tools';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { handleRouteError } from '@/lib/api-response';

async function detect(request: Request, probe: boolean) {
  try {
    requireConsoleOrigin(request);
    return NextResponse.json({ tools: await discover(probe), checked: Date.now() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) { return handleRouteError(err, 'Tool discovery failed'); }
}
export const GET = (request: Request) => detect(request, false);
export const POST = (request: Request) => detect(request, true);
