import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDbForTests, stmts } from '../db';
import { authorizeWorkBuddy, disconnectWorkBuddy, runWorkBuddyMessage, workBuddyAuthorizationUrl, workBuddyStatus } from '../workbuddy';

const mockFetch = vi.fn<typeof fetch>();
const configure = () => {
  vi.stubEnv('AIHOME_WORKBUDDY_CLIENT_ID', 'test-app');
  vi.stubEnv('AIHOME_WORKBUDDY_CLIENT_SECRET', 'fixture-secret');
  vi.stubEnv('AIHOME_WORKBUDDY_REDIRECT_URI', 'http://127.0.0.1:3011/api/fv/workbuddy/callback');
  vi.stubEnv('AIHOME_WORKBENCH_ENC_KEY', 'fixture-encryption-key');
};

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), 'aihome-workbuddy-'));
  vi.stubEnv('AIHOME_FV_DB', join(dir, 'fv.db'));
  vi.stubEnv('AIHOME_FV_LEGACY_DB', join(dir, 'no-legacy.db'));
  configure();
  vi.stubGlobal('fetch', mockFetch);
  mockFetch.mockReset();
});

afterEach(() => {
  resetDbForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function token(access = 'test-access', refresh = 'test-refresh') {
  return Response.json({ access_token: access, expires_in: 60, refresh_token: refresh });
}

function payload(data: Record<string, unknown>) {
  return Response.json({ code: 0, data });
}

describe('WorkBuddy desktop integration', () => {
  it('requests only desktop scopes and encrypts the refresh token', async () => {
    expect(workBuddyAuthorizationUrl('test-state').searchParams.get('scope')).toBe('user.localassistant.readable user.localassistant.invokable');
    mockFetch.mockResolvedValueOnce(token());
    await authorizeWorkBuddy('auth-code');
    expect(stmts.getWorkBuddyAuth()).toMatchObject({ client_id: 'test-app', refresh_encrypted: expect.stringMatching(/^enc:v1:/) });
    expect(stmts.getWorkBuddyAuth()?.refresh_encrypted).not.toContain('test-refresh');
    disconnectWorkBuddy();
    expect(await workBuddyStatus()).toBe('authorization_required');
  });

  it('refreshes an expired login once across simultaneous status checks', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T00:00:00Z'));
    mockFetch.mockResolvedValueOnce(token());
    await authorizeWorkBuddy('auth-code');
    const old = stmts.getWorkBuddyAuth()?.refresh_encrypted;
    vi.advanceTimersByTime(70_000);
    mockFetch.mockResolvedValueOnce(token('next-access', 'next-refresh'))
      .mockImplementation(async () => payload({ online: true }));
    expect(await Promise.all([workBuddyStatus(), workBuddyStatus()])).toEqual(['online', 'online']);
    expect(mockFetch.mock.calls.filter(([url]) => String(url).endsWith('/token'))).toHaveLength(2);
    expect(stmts.getWorkBuddyAuth()?.refresh_encrypted).not.toBe(old);
  });

  it('sends the user text and reads the reply after the returned message ID', async () => {
    mockFetch.mockResolvedValueOnce(token())
      .mockResolvedValueOnce(payload({ online: true }))
      .mockResolvedValueOnce(payload({ message_id: 'sent' }))
      .mockResolvedValueOnce(payload({ messages: [
        { message_id: 'reply', role: 'assistant', msg_type: 'text', content: ['Desk reply'], created_at: '2026-12-10T01:00:01Z' },
      ] }));
    await authorizeWorkBuddy('auth-code');
    const onSent = vi.fn();
    await expect(runWorkBuddyMessage('User task', onSent)).resolves.toEqual({ status: 'completed', text: 'Desk reply' });
    expect(onSent).toHaveBeenCalledWith('sent');
    expect(JSON.parse(String(mockFetch.mock.calls[2][1]?.body))).toEqual({ content: 'User task', msg_type: 'text' });
    expect(String(mockFetch.mock.calls[3][0])).toContain('message_id=sent');
  });

  it('does not resend after ambiguous delivery', async () => {
    mockFetch.mockResolvedValueOnce(token())
      .mockResolvedValueOnce(payload({ online: true }))
      .mockRejectedValueOnce(new TypeError('Disconnected'));
    await authorizeWorkBuddy('auth-code');
    await expect(runWorkBuddyMessage('User task', vi.fn())).resolves.toMatchObject({ status: 'unconfirmed' });
    expect(mockFetch.mock.calls.filter(([url, init]) => String(url).endsWith('/message') && init?.method === 'POST')).toHaveLength(1);
  });

  it('leaves an interleaved desktop conversation for the user to confirm', async () => {
    mockFetch.mockResolvedValueOnce(token()).mockResolvedValueOnce(payload({ online: true }))
      .mockResolvedValueOnce(payload({ message_id: 'sent' }))
      .mockResolvedValueOnce(payload({ messages: [
        { message_id: 'unrelated', role: 'user', msg_type: 'text', content: ['Desktop input'], created_at: '2026-12-10T01:00:00Z' },
        { message_id: 'reply', role: 'assistant', msg_type: 'text', content: ['Other reply'], created_at: '2026-12-10T01:00:01Z' },
      ] }));
    await authorizeWorkBuddy('auth-code');
    const result = await runWorkBuddyMessage('User task', vi.fn());
    expect(result.status).toBe('unconfirmed');
    expect(result.text).not.toContain('Other reply');
  });
});
