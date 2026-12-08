import { beforeEach, describe, expect, it } from 'vitest';
import { checkDomainMail, clearDomainMailCache, type DnsLookups } from '@/server/email-check';

function dnsError(code: string): Error {
  return Object.assign(new Error(code), { code });
}

function lookups(overrides: Partial<DnsLookups> = {}): DnsLookups & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    mx: (domain) => {
      calls.push(`mx ${domain}`);
      return Promise.resolve([{ exchange: 'mail.example.com' }]);
    },
    address: (domain) => {
      calls.push(`address ${domain}`);
      return Promise.resolve([]);
    },
    ...overrides,
  };
}

beforeEach(() => {
  clearDomainMailCache();
});

describe('checkDomainMail', () => {
  it('accepts a domain with a mail server', async () => {
    await expect(checkDomainMail('example.com', lookups())).resolves.toBe('ok');
  });

  it('refuses a domain that says it takes no mail (a null MX)', async () => {
    const dns = lookups({ mx: () => Promise.resolve([{ exchange: '.' }]) });
    await expect(checkDomainMail('example.com', dns)).resolves.toBe('no-mail');
    const empty = lookups({ mx: () => Promise.resolve([{ exchange: '' }]) });
    await expect(checkDomainMail('example.net', empty)).resolves.toBe('no-mail');
  });

  it('falls back to the domain address when there is no MX record', async () => {
    const dns = lookups({
      mx: () => Promise.reject(dnsError('ENODATA')),
      address: () => Promise.resolve(['203.0.113.7']),
    });
    await expect(checkDomainMail('example.com', dns)).resolves.toBe('ok');
  });

  it('refuses a name that does not exist', async () => {
    const dns = lookups({
      mx: () => Promise.reject(dnsError('ENOTFOUND')),
      address: () => Promise.resolve([]),
    });
    await expect(checkDomainMail('no-such-domain.example', dns)).resolves.toBe('no-mail');
  });

  it('lets the request through when DNS itself fails, and does not remember that', async () => {
    let attempts = 0;
    const dns = lookups({
      mx: () => {
        attempts += 1;
        return Promise.reject(dnsError('ESERVFAIL'));
      },
    });
    await expect(checkDomainMail('example.com', dns)).resolves.toBe('ok');
    await expect(checkDomainMail('example.com', dns)).resolves.toBe('ok');
    expect(attempts).toBe(2);
  });

  it('lets the request through when the address lookup fails after a missing MX', async () => {
    const dns = lookups({
      mx: () => Promise.reject(dnsError('ENODATA')),
      address: () => Promise.reject(dnsError('ETIMEOUT')),
    });
    await expect(checkDomainMail('example.com', dns)).resolves.toBe('ok');
  });

  it('remembers a clear answer for ten minutes, then asks again', async () => {
    const dns = lookups();
    let clock = 1_000;
    const now = () => clock;
    await checkDomainMail('Example.com', dns, now);
    await checkDomainMail('example.com', dns, now);
    expect(dns.calls.filter((call) => call.startsWith('mx'))).toHaveLength(1);
    clock += 10 * 60 * 1000 + 1;
    await checkDomainMail('example.com', dns, now);
    expect(dns.calls.filter((call) => call.startsWith('mx'))).toHaveLength(2);
  });
});
