import { describe, expect, it } from 'vitest';
import type { AssetLike } from '@/lib/asset-match';
import type { LatestRelease } from '@/server/releases';
import {
  handleVerify,
  verifySchema,
  type ConfirmedRequest,
  type VerifyOutcome,
} from '@/server/verify';

const TOKEN = '11111111-1111-4111-8111-111111111111';
const ORIGIN = 'http://localhost:3000';
const RELEASES_URL = 'https://github.com/oyedokunken/scrim/releases';

const asset = (name: string): AssetLike => ({
  name,
  url: `${RELEASES_URL}/download/v1.2.3/${name}`,
  size: 1,
});

const release: LatestRelease = {
  version: '1.2.3',
  url: `${RELEASES_URL}/tag/v1.2.3`,
  publishedAt: '2026-11-02T09:30:00Z',
  assets: [asset('Scrim-1.2.3-x64.exe'), asset('Scrim-1.2.3-x86_64.AppImage')],
};

const REQUEST: ConfirmedRequest = {
  firstTime: true,
  email: 'ada@example.com',
  name: 'Ada',
  updatesOptIn: false,
  unsubscribeToken: '22222222-2222-4222-8222-222222222222',
  downloadId: 'download-1',
  askedAt: new Date('2026-12-30T09:30:00Z'),
  os: 'windows',
  arch: null,
  format: null,
  version: '1.2.3',
};

const headers = (extra: Record<string, string> = {}) =>
  new Headers({
    'content-type': 'application/json',
    origin: ORIGIN,
    host: 'localhost:3000',
    ...extra,
  });

function setup(
  outcome: VerifyOutcome | Error = { kind: 'confirmed', request: REQUEST },
  getRelease: () => Promise<LatestRelease | null> = () => Promise.resolve(release),
) {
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
      getRelease,
      releasesUrl: RELEASES_URL,
      siteOrigin: ORIGIN,
      log: (message: string) => logs.push(message),
    },
  };
}

const post = (deps: ReturnType<typeof setup>['deps'], bodyText: string, h = headers()) =>
  handleVerify({ headers: h, bodyText }, deps);

const confirmed = (request: Partial<ConfirmedRequest>): VerifyOutcome => ({
  kind: 'confirmed',
  request: { ...REQUEST, ...request },
});

describe('verifySchema', () => {
  it('accepts a token that is a UUID and nothing else', () => {
    expect(verifySchema.safeParse({ token: TOKEN }).success).toBe(true);
    expect(verifySchema.safeParse({ token: 'abc' }).success).toBe(false);
    expect(verifySchema.safeParse({ token: TOKEN, extra: 1 }).success).toBe(false);
  });
});

describe('handleVerify', () => {
  it('names the installer for what the person asked for, once the link is opened', async () => {
    const { deps, seen } = setup();
    const result = await post(deps, JSON.stringify({ token: TOKEN }));
    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      ok: true,
      os: 'windows',
      download: {
        url: asset('Scrim-1.2.3-x64.exe').url,
        filename: 'Scrim-1.2.3-x64.exe',
        version: '1.2.3',
        direct: true,
      },
    });
    expect(seen).toEqual([TOKEN]);
  });

  it('picks the Linux package the person chose', async () => {
    const { deps } = setup(confirmed({ os: 'linux', arch: 'x64', format: 'appimage' }));
    const result = await post(deps, JSON.stringify({ token: TOKEN }));
    expect(result.body).toMatchObject({
      os: 'linux',
      download: { filename: 'Scrim-1.2.3-x86_64.AppImage', direct: true },
    });
  });

  it('points at the Releases page when no installer fits, and when there is no release', async () => {
    const none = setup(confirmed({ os: 'macos', arch: 'arm64' }));
    expect((await post(none.deps, JSON.stringify({ token: TOKEN }))).body).toMatchObject({
      download: { url: RELEASES_URL, filename: '', version: '1.2.3', direct: false },
    });
    const missing = setup(undefined, () => Promise.resolve(null));
    expect((await post(missing.deps, JSON.stringify({ token: TOKEN }))).body).toMatchObject({
      download: { url: RELEASES_URL, filename: '', version: '', direct: false },
    });
  });

  it('the first time, asks for the thank you email and the owner note', async () => {
    const { deps } = setup();
    const result = await post(deps, JSON.stringify({ token: TOKEN }));
    expect(result.note).toEqual({
      to: 'ada@example.com',
      name: 'Ada',
      os: 'windows',
      arch: null,
      updatesOptIn: false,
      version: '1.2.3',
      verified: true,
      downloadedAt: REQUEST.askedAt,
    });
    expect(result.email).toMatchObject({
      to: 'ada@example.com',
      name: 'Ada',
      os: 'windows',
      direct: true,
      filename: 'Scrim-1.2.3-x64.exe',
      version: '1.2.3',
      unsubscribeToken: REQUEST.unsubscribeToken,
      downloadId: 'download-1',
      timeZone: 'UTC',
    });
  });

  it('a second press of the link still gives the file, but sends no second email or note', async () => {
    const { deps } = setup(confirmed({ firstTime: false }));
    const result = await post(deps, JSON.stringify({ token: TOKEN }));
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ ok: true, download: { direct: true } });
    expect(result.note).toBeUndefined();
    expect(result.email).toBeUndefined();
  });

  it('says a link is not valid, or has expired, when no one holds the token, and names no file', async () => {
    const { deps } = setup({ kind: 'unknown' });
    const result = await post(deps, JSON.stringify({ token: TOKEN }));
    expect(result.status).toBe(404);
    expect(result.body).toMatchObject({ error: expect.stringContaining('expired') as string });
    expect(JSON.stringify(result.body)).not.toMatch(/exe|download/i);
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
    expect(result.body).not.toHaveProperty('download');
    expect(logs).toEqual(['Could not confirm an email address.']);
    expect(logs.join('')).not.toContain(TOKEN);
  });
});
