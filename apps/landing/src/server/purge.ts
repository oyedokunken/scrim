import 'server-only';

/** An address that is not confirmed after this long is deleted. The privacy page says the same. */
export const UNCONFIRMED_DAYS = 7;

export interface PurgeStore {
  /** Deletes unconfirmed people not touched since `before`, with their downloads. Returns how many. */
  deleteUnconfirmed(before: Date): Promise<number>;
}

/** The moment before which an unconfirmed address is too old to keep. */
export function purgeCutoff(now: Date): Date {
  return new Date(now.getTime() - UNCONFIRMED_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * Whether a request carries the scheduler's secret. The comparison does not stop at the first wrong
 * character. With no secret set the endpoint is off, so it can never run open.
 */
export function isAuthorizedCron(header: string | null, secret: string | undefined): boolean {
  if (secret === undefined || secret === '' || header === null) return false;
  const expected = `Bearer ${secret}`;
  if (header.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= header.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return difference === 0;
}

/** Deletes addresses nobody confirmed in time. Returns how many people were removed. */
export async function purgeUnconfirmed(store: PurgeStore, now: Date = new Date()): Promise<number> {
  return store.deleteUnconfirmed(purgeCutoff(now));
}
