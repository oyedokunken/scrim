import { describe, expect, it } from 'vitest';
import { isAuthorizedCron, purgeCutoff, purgeUnconfirmed, UNCONFIRMED_DAYS } from '@/server/purge';

describe('purgeCutoff', () => {
  it('is seven days before now', () => {
    expect(UNCONFIRMED_DAYS).toBe(7);
    expect(purgeCutoff(new Date('2026-12-15T03:00:00Z')).toISOString()).toBe(
      '2026-12-08T03:00:00.000Z',
    );
  });
});

describe('purgeUnconfirmed', () => {
  it('asks the store to delete everything older than the cutoff and returns the count', async () => {
    const seen: Date[] = [];
    const removed = await purgeUnconfirmed(
      {
        deleteUnconfirmed: (before) => {
          seen.push(before);
          return Promise.resolve(4);
        },
      },
      new Date('2026-12-15T03:00:00Z'),
    );
    expect(removed).toBe(4);
    expect(seen.map((date) => date.toISOString())).toEqual(['2026-12-08T03:00:00.000Z']);
  });
});

describe('isAuthorizedCron', () => {
  const secret = 'a-long-enough-secret';

  it('accepts only the exact bearer token', () => {
    expect(isAuthorizedCron(`Bearer ${secret}`, secret)).toBe(true);
    expect(isAuthorizedCron(`Bearer ${secret}x`, secret)).toBe(false);
    expect(isAuthorizedCron('Bearer a-long-enough-secreT', secret)).toBe(false);
    expect(isAuthorizedCron(secret, secret)).toBe(false);
    expect(isAuthorizedCron(null, secret)).toBe(false);
  });

  it('is off when no secret is set, even for an empty bearer', () => {
    expect(isAuthorizedCron('Bearer ', undefined)).toBe(false);
    expect(isAuthorizedCron('Bearer ', '')).toBe(false);
    expect(isAuthorizedCron(null, undefined)).toBe(false);
  });
});
