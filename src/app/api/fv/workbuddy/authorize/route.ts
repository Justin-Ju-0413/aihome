import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { jsonError } from '@/lib/api-response';
import { workBuddyAuthorizationUrl, workBuddyConfig, WORKBUDDY_STATE_COOKIE } from '@/lib/fv/workbuddy';

export async function GET(request: NextRequest) {
  const config = workBuddyConfig();
  if (!config) return jsonError('WorkBuddy desktop authorization is not configured.', 503, 'WORKBUDDY_SETUP');
  if (request.nextUrl.origin !== config.callback.origin || request.headers.get('sec-fetch-site') === 'cross-site') {
    return jsonError('Start WorkBuddy authorization from the configured AIHome address.', 403);
  }

  const state = randomBytes(32).toString('base64url');
  const response = NextResponse.redirect(workBuddyAuthorizationUrl(state));
  response.headers.set('Cache-Control', 'no-store');
  response.cookies.set(WORKBUDDY_STATE_COOKIE, state, {
    httpOnly: true, sameSite: 'lax', path: '/api/fv/workbuddy',
    secure: config.callback.protocol === 'https:', maxAge: 600,
  });
  return response;
}
