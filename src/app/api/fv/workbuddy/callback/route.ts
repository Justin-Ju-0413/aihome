import { NextRequest, NextResponse } from 'next/server';
import { ensureFvInit } from '@/lib/fv/init';
import { authorizeWorkBuddy, workBuddyConfig, WORKBUDDY_STATE_COOKIE } from '@/lib/fv/workbuddy';
import { handleRouteError, jsonError } from '@/lib/api-response';

export async function GET(request: NextRequest) {
  const config = workBuddyConfig();
  const state = request.nextUrl.searchParams.get('state');
  const code = request.nextUrl.searchParams.get('code');
  const expected = request.cookies.get(WORKBUDDY_STATE_COOKIE)?.value;
  if (!config || request.nextUrl.origin !== config.callback.origin || !state || state !== expected || !code) {
    return jsonError('WorkBuddy authorization was not confirmed. Start it again from Console.', 400);
  }

  let response: NextResponse;
  try {
    ensureFvInit();
    await authorizeWorkBuddy(code);
    response = NextResponse.redirect(new URL('/console?tab=match', config.callback));
  } catch (err) {
    response = handleRouteError(err, 'WorkBuddy authorization did not complete');
  }
  response.headers.set('Cache-Control', 'no-store');
  response.cookies.set(WORKBUDDY_STATE_COOKIE, '', {
    httpOnly: true, sameSite: 'lax', path: '/api/fv/workbuddy',
    secure: config.callback.protocol === 'https:', maxAge: 0,
  });
  return response;
}
