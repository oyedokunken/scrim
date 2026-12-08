import 'server-only';
import { matchAsset } from '@/lib/asset-match';
import { downloadRequestSchema, fieldErrors, type DownloadResponse } from '@/lib/download-request';
import { resolveTimeZone } from '@/lib/email-date';
import { emailDomain, isDisposableDomain } from '@/lib/email-domain';
import { isOwnOrigin } from '@/lib/origins';
import { clientIp, hashIp, truncateUserAgent } from './ip';
import type { LatestRelease } from './releases';

/** What a visitor reads under the email field when the address is not a real one. */
export const FAKE_EMAIL_MESSAGE =
  'We do not accept fake emails. Use your real email address to download.';

/** At most this many downloads from one network in an hour. */
export const HOURLY_LIMIT = 10;
/** The largest request body we read, in bytes. A real form is a few hundred. */
export const MAX_BODY_BYTES = 4096;

export interface RecordEntry {
  email: string;
  name: string;
  updatesOptIn: boolean;
  os: 'windows' | 'macos' | 'linux';
  arch: 'x64' | 'arm64' | null;
  version: string;
  ipHash: string;
  userAgent: string | null;
}

/** What recording a download tells us, which the email needs. */
export interface RecordResult {
  downloadId: string;
  /** The token behind this person's unsubscribe link. */
  unsubscribeToken: string;
  /** The token behind the confirm link, or null when this person already confirmed. */
  verifyToken: string | null;
  /** True when this address was already emailed within the last hour. */
  emailedRecently: boolean;
}

/** What the handler needs from a database. */
export interface DownloadStore {
  countRecent(ipHash: string, since: Date): Promise<number>;
  record(entry: RecordEntry): Promise<RecordResult>;
  markEmailSent(downloadId: string): Promise<void>;
}

/** Everything needed to send the thank you email after the response has gone out. */
export interface EmailJob {
  to: string;
  name: string;
  os: 'windows' | 'macos' | 'linux';
  arch: 'x64' | 'arm64' | null;
  updatesOptIn: boolean;
  direct: boolean;
  filename: string;
  version: string;
  url: string;
  unsubscribeToken: string;
  /** Set when the email should carry a confirm link, null for someone who already confirmed. */
  verifyToken: string | null;
  downloadId: string;
  /** The visitor's time zone, only for writing the time in their email. Never stored. */
  timeZone: string;
}

/** What the owner's note needs. A download email job carries all of it. */
export interface OwnerNoteJob {
  to: string;
  name: string;
  os: 'windows' | 'macos' | 'linux';
  arch: 'x64' | 'arm64' | null;
  updatesOptIn: boolean;
  version: string;
  direct?: boolean;
  filename?: string;
  /** Set when the note is sent after the address was confirmed. */
  verified?: boolean;
  /** When the download was asked for. Without it the note says now. */
  downloadedAt?: Date;
}

export interface DownloadDeps {
  store: DownloadStore;
  getRelease: () => Promise<LatestRelease | null>;
  /** Whether a domain can receive mail. Left out in tests that do not need DNS. */
  checkEmailDomain?: (domain: string) => Promise<'ok' | 'no-mail'>;
  /** The secret that keys the IP hash. */
  ipSecret: string;
  releasesUrl: string;
  /** The site's own origin, for the same origin check. */
  siteOrigin: string;
  now?: () => Date;
  /** Called with a message that never carries personal data. */
  log?: (message: string) => void;
}

export interface HandlerInput {
  headers: Headers;
  bodyText: string;
}

export interface HandlerResult {
  status: number;
  body: DownloadResponse | { error: string; fields?: Record<string, string> };
  /** Present when a thank you email should be sent once the response is out. */
  email?: EmailJob;
}

/**
 * The download request, start to finish. It validates, refuses abuse and works out which file to
 * send the visitor to. Keeping the count and the record is bookkeeping: if the database fails,
 * the visitor still gets their file. Nothing here logs a name, an email or an IP address.
 */
export async function handleDownloadRequest(
  { headers, bodyText }: HandlerInput,
  deps: DownloadDeps,
): Promise<HandlerResult> {
  const log = deps.log ?? (() => undefined);
  const now = deps.now?.() ?? new Date();

  if (!(headers.get('content-type') ?? '').toLowerCase().includes('application/json')) {
    return { status: 415, body: { error: 'Send the request as JSON.' } };
  }
  if (new TextEncoder().encode(bodyText).length > MAX_BODY_BYTES) {
    return { status: 413, body: { error: 'That request is too large.' } };
  }
  if (!isOwnOrigin(headers, deps.siteOrigin)) {
    return { status: 403, body: { error: 'This request must come from the Scrim website.' } };
  }

  let json: unknown;
  try {
    json = JSON.parse(bodyText);
  } catch {
    return { status: 400, body: { error: 'That request could not be read.' } };
  }
  const parsed = downloadRequestSchema.safeParse(json);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: 'Check the form and try again.', fields: fieldErrors(parsed.error) },
    };
  }
  const request = parsed.data;

  // A person never sees the honeypot, so a filled one is a bot. It gets a normal looking answer
  // and nothing is stored, so it learns nothing.
  if (request.website !== undefined && request.website !== '') {
    return {
      status: 200,
      body: { url: deps.releasesUrl, filename: '', version: '', direct: false },
    };
  }

  const ipHash = hashIp(clientIp(headers), deps.ipSecret);

  try {
    const since = new Date(now.getTime() - 60 * 60 * 1000);
    if ((await deps.store.countRecent(ipHash, since)) >= HOURLY_LIMIT) {
      return {
        status: 429,
        body: { error: 'Too many downloads from this network. Please try again in an hour.' },
      };
    }
  } catch {
    log('Could not check the download rate limit.');
  }

  // The address has to be one a person can read. A throwaway service or a domain with no mail
  // server is refused here, with a message the form shows under the email field. A failed DNS
  // lookup lets the request through, so a network hiccup never stops a real download.
  const domain = emailDomain(request.email);
  if (isDisposableDomain(domain)) {
    return {
      status: 400,
      body: {
        error: 'Check the form and try again.',
        fields: { email: FAKE_EMAIL_MESSAGE },
      },
    };
  }
  if (deps.checkEmailDomain !== undefined) {
    let mail: 'ok' | 'no-mail' = 'ok';
    try {
      mail = await deps.checkEmailDomain(domain);
    } catch {
      log('Could not check an email domain.');
    }
    if (mail === 'no-mail') {
      return {
        status: 400,
        body: {
          error: 'Check the form and try again.',
          fields: { email: FAKE_EMAIL_MESSAGE },
        },
      };
    }
  }

  const release = await deps.getRelease();
  const asset =
    release === null
      ? null
      : matchAsset(release.assets, {
          os: request.os,
          arch: request.arch,
          format: request.format,
        });

  let recorded: RecordResult | null = null;
  try {
    recorded = await deps.store.record({
      email: request.email,
      name: request.name,
      updatesOptIn: request.updatesOptIn,
      os: request.os,
      arch: request.arch ?? null,
      version: release?.version ?? 'unreleased',
      ipHash,
      userAgent: truncateUserAgent(headers.get('user-agent')),
    });
  } catch {
    log('Could not record a download.');
  }

  const body: DownloadResponse = {
    url: asset?.url ?? deps.releasesUrl,
    filename: asset?.name ?? '',
    version: release?.version ?? '',
    direct: asset !== null,
  };

  // The email needs the unsubscribe token, so it only goes out when the download was recorded.
  // It is at most one per address per hour, so the form cannot be used to flood someone.
  if (recorded === null || recorded.emailedRecently) {
    return { status: 200, body };
  }
  return {
    status: 200,
    body,
    email: {
      to: request.email,
      name: request.name,
      os: request.os,
      arch: request.arch ?? null,
      updatesOptIn: request.updatesOptIn,
      direct: body.direct,
      filename: body.filename,
      version: body.version,
      url: body.url,
      unsubscribeToken: recorded.unsubscribeToken,
      verifyToken: recorded.verifyToken,
      downloadId: recorded.downloadId,
      timeZone: resolveTimeZone(request.timeZone),
    },
  };
}
