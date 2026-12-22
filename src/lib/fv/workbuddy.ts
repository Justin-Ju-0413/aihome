import { HttpError } from '@/lib/api-response';
import { decryptKey, encryptKey, isEncrypted } from '@/lib/workbench/crypto';
import { stmts } from './db';

const API = 'https://www.workbuddy.cn/openapi/v2';
const SCOPES = ['user.localassistant.readable', 'user.localassistant.invokable'];
const CALLBACK = '/api/fv/workbuddy/callback';
export const WORKBUDDY_STATE_COOKIE = 'aihome_workbuddy_oauth';

interface WorkBuddyConfig {
  clientId: string;
  clientSecret: string;
  callback: URL;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
}

export type WorkBuddyStatus = 'unconfigured' | 'authorization_required' | 'online' | 'offline' | 'unavailable';

export function workBuddyConfig(): WorkBuddyConfig | null {
  const clientId = process.env.AIHOME_WORKBUDDY_CLIENT_ID;
  const clientSecret = process.env.AIHOME_WORKBUDDY_CLIENT_SECRET;
  const callbackUrl = process.env.AIHOME_WORKBUDDY_REDIRECT_URI;
  if (!clientId || !clientSecret || !callbackUrl) return null;
  if (process.platform !== 'darwin' && !process.env.AIHOME_WORKBENCH_ENC_KEY) return null;
  try {
    const callback = new URL(callbackUrl);
    if (!['http:', 'https:'].includes(callback.protocol) ||
        !['127.0.0.1', 'localhost', '[::1]'].includes(callback.hostname) ||
        callback.pathname !== CALLBACK || callback.search || callback.hash || callback.username || callback.password) return null;
    return { clientId, clientSecret, callback };
  } catch {
    return null;
  }
}

function configured(): WorkBuddyConfig {
  const config = workBuddyConfig();
  if (!config) throw new HttpError(503, 'WorkBuddy desktop authorization is not configured.', 'WORKBUDDY_SETUP');
  return config;
}

function authorizationRequired(): HttpError {
  return new HttpError(401, 'Authorize the WorkBuddy desktop assistant in Console.', 'WORKBUDDY_AUTH');
}

export function workBuddyAuthorizationUrl(state: string): URL {
  const config = configured();
  const url = new URL(API + '/authorize');
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri: config.callback.href,
    scope: SCOPES.join(' '),
    state,
  }).toString();
  return url;
}

async function exchangeToken(config: WorkBuddyConfig, fields: Record<string, string>): Promise<TokenResponse> {
  const response = await fetch(API + '/token', {
    method: 'POST',
    body: new URLSearchParams({ ...fields, client_id: config.clientId, client_secret: config.clientSecret }),
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw authorizationRequired();
  const token: TokenResponse = await response.json();
  if (!token?.access_token || !(Number(token.expires_in) > 0) ||
      (token.scope && !SCOPES.every((scope) => token.scope?.split(/\s+/).includes(scope)))) {
    throw authorizationRequired();
  }
  return token;
}

let memo: { key: string; accessToken: string; expiresAt: number } | undefined;
let pendingRefresh: { key: string; token: Promise<string> } | undefined;

function memoize(key: string, token: TokenResponse): string {
  const accessToken = token.access_token!;
  memo = { key, accessToken, expiresAt: Date.now() + Number(token.expires_in) * 1000 };
  return accessToken;
}

export async function authorizeWorkBuddy(code: string): Promise<void> {
  const config = configured();
  const token = await exchangeToken(config, {
    grant_type: 'authorization_code', code, redirect_uri: config.callback.href,
  });
  if (!token.refresh_token) throw authorizationRequired();
  const key = encryptKey(token.refresh_token);
  stmts.saveWorkBuddyAuth(config.clientId, key);
  memoize(key, token);
}

export function disconnectWorkBuddy(): void {
  stmts.deleteWorkBuddyAuth();
  memo = undefined;
}

function storedAuthorization(config: WorkBuddyConfig) {
  const row = stmts.getWorkBuddyAuth();
  if (row?.client_id !== config.clientId || !isEncrypted(row.refresh_encrypted)) throw authorizationRequired();
  return row;
}

export function requireWorkBuddyAuthorization(): void {
  storedAuthorization(configured());
}

async function accessToken(): Promise<string> {
  const config = configured();
  const row = storedAuthorization(config);
  const key = row.refresh_encrypted;
  if (memo?.key === key && memo.expiresAt > Date.now() + 15_000) return memo.accessToken;
  if (pendingRefresh?.key === key) return pendingRefresh.token;

  let refreshToken: string;
  try {
    refreshToken = decryptKey(key);
  } catch {
    throw authorizationRequired();
  }
  const token = (async () => {
    const next = await exchangeToken(config, { grant_type: 'refresh_token', refresh_token: refreshToken });
    if (storedAuthorization(config).refresh_encrypted !== key) throw authorizationRequired();
    if (!next.refresh_token || next.refresh_token === refreshToken) return memoize(key, next);
    const nextKey = encryptKey(next.refresh_token);
    stmts.saveWorkBuddyAuth(config.clientId, nextKey);
    return memoize(nextKey, next);
  })();
  pendingRefresh = { key, token };
  try {
    return await token;
  } finally {
    if (pendingRefresh?.token === token) pendingRefresh = undefined;
  }
}

async function localAssistant<T>(route: string, message?: string): Promise<T> {
  const token = await accessToken();
  const issue = (access: string) => fetch(API + '/localassistant' + route, {
    method: message === undefined ? 'GET' : 'POST',
    headers: { Authorization: 'Bearer ' + access, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: message === undefined ? undefined : JSON.stringify({ content: message, msg_type: 'text' }),
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  let response = await issue(token);
  if (response.status === 401 && memo?.accessToken === token) memo = undefined;
  if (response.status === 401 && message === undefined) response = await issue(await accessToken());
  if (response.status === 401 || response.status === 403) throw authorizationRequired();
  if (!response.ok) throw new HttpError(502, 'WorkBuddy did not confirm the request.', 'WORKBUDDY_REQUEST');
  const reply: { code?: number; data?: T } = await response.json();
  if (reply?.code !== 0 || !reply.data) throw new HttpError(502, 'WorkBuddy did not confirm the request.', 'WORKBUDDY_REQUEST');
  return reply.data;
}

export async function workBuddyStatus(): Promise<WorkBuddyStatus> {
  if (!workBuddyConfig()) return 'unconfigured';
  try {
    const { online } = await localAssistant<{ online: boolean }>('');
    return online === true ? 'online' : 'offline';
  } catch (err) {
    return err instanceof HttpError && err.code === 'WORKBUDDY_AUTH' ? 'authorization_required' : 'unavailable';
  }
}

interface DesktopMessage {
  message_id: string;
  role: string;
  content: unknown[];
  msg_type: string;
  created_at: string;
}

export type DesktopReply = { status: 'completed' | 'unconfirmed'; text: string };

export async function runWorkBuddyMessage(text: string, onSent: (messageId: string) => void): Promise<DesktopReply> {
  const { online } = await localAssistant<{ online: boolean }>('');
  if (online !== true) throw new HttpError(409, 'Open the signed-in WorkBuddy desktop assistant first.', 'WORKBUDDY_OFFLINE');
  let id: string | undefined;
  try {
    const sent = await localAssistant<{ message_id: string }>('/message', text);
    id = typeof sent.message_id === 'string' && sent.message_id ? sent.message_id : undefined;
  } catch (err) {
    if (err instanceof HttpError && err.code === 'WORKBUDDY_AUTH') throw err;
  }
  if (!id) return { status: 'unconfirmed', text: 'WorkBuddy did not confirm delivery. Check the desktop assistant before sending again.' };
  onSent(id);

  const deadline = Date.now() + 90_000;
  const route = '/message?' + new URLSearchParams({ message_id: id }).toString();
  while (Date.now() < deadline) {
    try {
      const { messages } = await localAssistant<{ messages: DesktopMessage[] }>(route);
      const message = [...messages].sort((a, b) => a.created_at.localeCompare(b.created_at)).find((item) =>
        item.message_id !== id && (item.role === 'user' || item.role === 'assistant' &&
          (item.msg_type === 'text' || item.msg_type === 'permission_request')),
      );
      if (message?.role === 'user' || message?.msg_type === 'permission_request') break;
      const reply = message?.content.filter((part): part is string => typeof part === 'string').join('\n').trim();
      if (reply) return { status: 'completed', text: reply };
    } catch (err) {
      if (err instanceof HttpError && err.code === 'WORKBUDDY_AUTH') break;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return { status: 'unconfirmed', text: 'WorkBuddy delivery was recorded. Check the desktop assistant to confirm the reply or handle a permission prompt.' };
}
