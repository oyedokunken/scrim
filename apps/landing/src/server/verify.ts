import 'server-only';
import { z } from 'zod';
import { matchAsset } from '@/lib/asset-match';
import type { ConfirmedResponse, DownloadResponse } from '@/lib/download-request';
import { isOwnOrigin } from '@/lib/origins';
import type { EmailJob, OwnerNoteJob } from './downloads';
import type { LatestRelease } from './releases';

export const verifySchema = z.strictObject({
  token: z.uuid('That confirm link is not valid.'),
});

/** What the person behind a confirm link asked for, and who they are. */
export interface ConfirmedRequest {
  /** True the first time this request is confirmed. A second press of the link is not. */
  firstTime: boolean;
  email: string;
  name: string;
  updatesOptIn: boolean;
  unsubscribeToken: string;
  downloadId: string;
  /** When the download was asked for. */
  askedAt: Date;
  os: 'windows' | 'macos' | 'linux';
  arch: 'x64' | 'arm64' | null;
  format: 'appimage' | 'deb' | null;
  version: string;
}

/** What confirming an address found. */
export type VerifyOutcome = { kind: 'unknown' } | { kind: 'confirmed'; request: ConfirmedRequest };

export interface VerifyStore {
  /** Marks the address behind a token as confirmed and the person's latest request with it. */
  verify(token: string): Promise<VerifyOutcome>;
}

export interface VerifyDeps {
  store: VerifyStore;
  getRelease: () => Promise<LatestRelease | null>;
  releasesUrl: string;
  siteOrigin: string;
  log?: (message: string) => void;
}

export interface VerifyResult {
  status: number;
  body: ConfirmedResponse | { error: string };
  /** Present the first time a request is confirmed, so the owner can be told. */
  note?: OwnerNoteJob;
  /** Present the first time a request is confirmed, so the visitor gets the thank you email. */
  email?: EmailJob;
}

/**
 * Confirms an email address and answers with the file to download. Like unsubscribing, it only
 * runs for a POST from our own page, because mail scanners open every link in a message and a GET
 * must never change anything. The file is named only here, so nobody gets it without a working
 * link from their own inbox.
 */
export async function handleVerify(
  input: { headers: Headers; bodyText: string },
  deps: VerifyDeps,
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
          'This confirm link is not valid, or it has expired. Ask for Scrim again to get a new one.',
      },
    };
  }

  const { request } = outcome;
  const release = await deps.getRelease();
  const asset =
    release === null
      ? null
      : matchAsset(release.assets, {
          os: request.os,
          arch: request.arch ?? undefined,
          format: request.format ?? undefined,
        });
  const download: DownloadResponse = {
    url: asset?.url ?? deps.releasesUrl,
    filename: asset?.name ?? '',
    version: release?.version ?? '',
    direct: asset !== null,
  };

  const body: ConfirmedResponse = { ok: true, os: request.os, download };
  if (!request.firstTime) return { status: 200, body };

  return {
    status: 200,
    body,
    note: {
      to: request.email,
      name: request.name,
      os: request.os,
      arch: request.arch,
      updatesOptIn: request.updatesOptIn,
      version: download.version === '' ? request.version : download.version,
      verified: true,
      downloadedAt: request.askedAt,
    },
    email: {
      to: request.email,
      name: request.name,
      os: request.os,
      arch: request.arch,
      updatesOptIn: request.updatesOptIn,
      direct: download.direct,
      filename: download.filename,
      version: download.version,
      url: download.url,
      unsubscribeToken: request.unsubscribeToken,
      downloadId: request.downloadId,
      timeZone: 'UTC',
    },
  };
}
