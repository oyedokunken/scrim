import 'server-only';
import { z } from 'zod';
import { isOwnOrigin } from '@/lib/origins';
import type { OwnerNoteJob } from './downloads';

export const verifySchema = z.strictObject({
  token: z.uuid('That confirm link is not valid.'),
});

/** What confirming an address found. */
export type VerifyOutcome =
  { kind: 'unknown' } | { kind: 'already' } | { kind: 'verified'; note: OwnerNoteJob };

export interface VerifyStore {
  /** Marks the address behind a token as confirmed, once. */
  verify(token: string): Promise<VerifyOutcome>;
}

export interface VerifyResult {
  status: number;
  body: { ok: true; already: boolean } | { error: string };
  /** Present the first time an address is confirmed, so the owner can be told. */
  note?: OwnerNoteJob;
}

/**
 * Confirms an email address. Like unsubscribing, it only runs for a POST from our own page, because
 * mail scanners open every link in a message and a GET must never change anything.
 */
export async function handleVerify(
  input: { headers: Headers; bodyText: string },
  deps: { store: VerifyStore; siteOrigin: string; log?: (message: string) => void },
): Promise<VerifyResult> {
  if (!(input.headers.get('content-type') ?? '').toLowerCase().includes('application/json')) {
    return { status: 415, body: { error: 'Send the request as JSON.' } };
  }
  if (input.bodyText.length > 512) {
    return { status: 413, body: { error: 'That request is too large.' } };
  }
  if (!isOwnOrigin(input.headers, deps.siteOrigin)) {
    return { status: 403, body: { error: 'This request must come from the Scrim website.' } };
  }

  let json: unknown;
  try {
    json = JSON.parse(input.bodyText);
  } catch {
    return { status: 400, body: { error: 'That request could not be read.' } };
  }
  const parsed = verifySchema.safeParse(json);
  if (!parsed.success) {
    return { status: 400, body: { error: 'That confirm link is not valid.' } };
  }

  let outcome: VerifyOutcome;
  try {
    outcome = await deps.store.verify(parsed.data.token);
  } catch {
    deps.log?.('Could not confirm an email address.');
    return { status: 500, body: { error: 'Something went wrong. Please try again.' } };
  }

  if (outcome.kind === 'unknown') {
    return {
      status: 404,
      body: {
        error:
          'This confirm link is not valid, or it has expired. Download Scrim again to get a new one.',
      },
    };
  }
  if (outcome.kind === 'already') return { status: 200, body: { ok: true, already: true } };
  return { status: 200, body: { ok: true, already: false }, note: outcome.note };
}
