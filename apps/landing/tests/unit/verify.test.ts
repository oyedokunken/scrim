import { describe, expect, it } from 'vitest';
import type { OwnerNoteJob } from '@/server/downloads';
import { handleVerify, verifySchema, type VerifyOutcome } from '@/server/verify';

const TOKEN = '11111111-1111-4111-8111-111111111111';
const ORIGIN = 'http://localhost:3000';

const NOTE: OwnerNoteJob = {
  to: 'ada@example.com',
  name: 'Ada',
  os: 'windows',
  arch: 'x64',
  updatesOptIn: false,
  version: '1.1.4',
  verified: true,
};

const headers = (extra: Record<string, string> = {}) =>
  new Headers({
    'content-type': 'application/json',
    origin: ORIGIN,
    host: 'localhost:3000',
    ...extra,
  });

function setup(outcome: VerifyOutcome | Error = { kind: 'verified', note: NOTE }) {
  const seen: string[] = [];
  const logs: string[] = [];
  return {
    seen,
    logs,
    deps: {
      store: {
        verify: (token: string) => {
          seen.push(token);
          return outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome);
        },
      },
      siteOrigin: ORIGIN,
      log: (message: string) => logs.push(message),
    },
  };
}

const post = (deps: ReturnType<typeof setup>['deps'], bodyText: string, h = headers()) =>
  handleVerify({ headers: h, bodyText }, deps);

describe('verifySchema', () => {
  it('accepts a token that is a UUID and nothing else', () => {
    expect(verifySchema.safeParse({ token: TOKEN }).success).toBe(true);
    expect(verifySchema.safeParse({ token: 'abc' }).success).toBe(false);
    expect(verifySchema.safeParse({ token: TOKEN, extra: 1 }).success).toBe(false);
  });
});

describe('handleVerify', () => {
  it('confirms the address and hands back the owner note the first time', async () => {
    const { deps, seen } = setup();
    const result = await post(deps, JSON.stringify({ token: TOKEN }));
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ ok: true, already: false });
    expect(result.note).toEqual(NOTE);
    expect(seen).toEqual([TOKEN]);
  });

  it('answers a second press without a second owner note', async () => {
    const { deps } = setup({ kind: 'already' });
    const result = await post(deps, JSON.stringify({ token: TOKEN }));
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ ok: true, already: true });
    expect(result.note).toBeUndefined();
  });

  it('says a link is not valid, or has expired, when no one holds the token', async () => {
    const { deps } = setup({ kind: 'unknown' });
    const result = await post(deps, JSON.stringify({ token: TOKEN }));
    expect(result.status).toBe(404);
    expect(result.body).toMatchObject({ error: expect.stringContaining('expired') as string });
  });

  it('refuses anything that is not JSON from our own page', async () => {
    const { deps, seen } = setup();
    expect((await post(deps, '{}', headers({ 'content-type': 'text/plain' }))).status).toBe(415);
    expect((await post(deps, 'x'.repeat(600))).status).toBe(413);
    const foreign = headers({ origin: 'https://evil.example' });
    expect((await post(deps, JSON.stringify({ token: TOKEN }), foreign)).status).toBe(403);
    expect((await post(deps, '{not json')).status).toBe(400);
    expect((await post(deps, JSON.stringify({ token: 'nope' }))).status).toBe(400);
    expect(seen).toEqual([]);
  });

  it('fails with a plain message and logs nothing personal when the store breaks', async () => {
    const { deps, logs } = setup(new Error('db down'));
    const result = await post(deps, JSON.stringify({ token: TOKEN }));
    expect(result.status).toBe(500);
    expect(logs).toEqual(['Could not confirm an email address.']);
    expect(logs.join('')).not.toContain(TOKEN);
  });
});
