import 'server-only';
import { resolve4, resolve6, resolveMx } from 'node:dns/promises';

/** What a domain's DNS says about receiving mail. */
export type DomainMail = 'ok' | 'no-mail';

export interface DnsLookups {
  mx(domain: string): Promise<{ exchange: string }[]>;
  address(domain: string): Promise<string[]>;
}

/** DNS answers that mean "this name has no such record", as opposed to "the lookup failed". */
const ABSENT = new Set(['ENOTFOUND', 'ENODATA', 'NXDOMAIN']);

function isAbsent(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    ABSENT.has(error.code)
  );
}

/** An empty list for a name with no such record. Any other failure still throws. */
async function orNone(lookup: Promise<string[]>): Promise<string[]> {
  try {
    return await lookup;
  } catch (error) {
    if (isAbsent(error)) return [];
    throw error;
  }
}

const defaultLookups: DnsLookups = {
  mx: (domain) => resolveMx(domain),
  address: async (domain) => [
    ...(await orNone(resolve4(domain))),
    ...(await orNone(resolve6(domain))),
  ],
};

const TIMEOUT_MS = 2500;
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map<string, { result: DomainMail; expires: number }>();

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return new Promise<T>((resolvePromise, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('timeout'));
    }, TIMEOUT_MS);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolvePromise(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error('lookup failed'));
      },
    );
  });
}

/**
 * Asks DNS whether a domain can receive mail. A domain with a mail server (MX) can. With none, mail
 * falls back to the domain's own address, so that counts too. A "null MX" (a single dot) says the
 * domain refuses mail, and a name that does not exist cannot receive any.
 *
 * Only a clear "no" returns `no-mail`. A timeout or a broken resolver returns `ok`, because a DNS
 * hiccup must never stop a real person from downloading.
 */
export async function checkDomainMail(
  domain: string,
  lookups: DnsLookups = defaultLookups,
  now: () => number = Date.now,
): Promise<DomainMail> {
  const key = domain.toLowerCase();
  const cached = cache.get(key);
  if (cached !== undefined && cached.expires > now()) return cached.result;

  const remember = (result: DomainMail): DomainMail => {
    cache.set(key, { result, expires: now() + CACHE_MS });
    return result;
  };

  try {
    const records = await withTimeout(lookups.mx(key));
    if (records.length > 0) {
      return remember(
        records.every((record) => record.exchange.replace(/\.$/, '') === '') ? 'no-mail' : 'ok',
      );
    }
  } catch (error) {
    if (!isAbsent(error)) return 'ok';
  }

  try {
    const addresses = await withTimeout(lookups.address(key));
    return remember(addresses.length > 0 ? 'ok' : 'no-mail');
  } catch (error) {
    return isAbsent(error) ? remember('no-mail') : 'ok';
  }
}

/** Clears the answers remembered between requests. Tests use it. */
export function clearDomainMailCache(): void {
  cache.clear();
}
