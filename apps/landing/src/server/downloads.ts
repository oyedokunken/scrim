import 'server-only';
import { downloadRequestSchema, fieldErrors, type PendingResponse } from '@/lib/download-request';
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
  format: 'appimage' | 'deb' | null;
  version: string;
  ipHash: string;
  userAgent: string | null;
}

/** What recording a download tells us, which the email needs. */
export interface RecordResult {
  downloadId: string;
  /** The token behind this person's unsubscribe link. */
  unsubscribeToken: string;
  /** The token behind the confirm link. */
  verifyToken: string;
  /** True when this address was already emailed within the last hour. */
  emailedRecently: boolean;
}

/** What the handler needs from a database. */
export interface DownloadStore {
  countRecent(ipHash: string, since: Date): Promise<number>;
  record(entry: RecordEntry): Promise<RecordResult>;
  markEmailSent(downloadId: string): Promise<void>;
}

/** Everything needed to send the confirm link after the response has gone out. */
export interface ConfirmJob {
  to: string;
  name: string;
  os: 'windows' | 'macos' | 'linux';
  unsubscribeToken: string;
  verifyToken: string;
  downloadId: string;
  /** The visitor's time zone, only for writing the time in their email. Never stored. */
  timeZone: string;
}

/** Everything needed to send the thank you email, once the visitor has confirmed. */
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
  body: PendingResponse | { error: string; fields?: Record<string, string> };
  /** Present when the confirm link should be emailed once the response is out. */
  email?: ConfirmJob;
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
      body: { pending: true, emailed: true },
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

  // The version is recorded with the request. The file itself is only handed out after the
  // visitor confirms their email, so nothing here names an installer.
  const release = await deps.getRelease();

  let recorded: RecordResult;
  try {
    recorded = await deps.store.record({
      email: request.email,
      name: request.name,
      updatesOptIn: request.updatesOptIn,
      os: request.os,
      arch: request.arch ?? null,
      format: request.format ?? null,
      version: release?.version ?? 'unreleased',
      ipHash,
      userAgent: truncateUserAgent(headers.get('user-agent')),
    });
  } catch {
    // Without a record there is no link to send, so the visitor is asked to try again.
    log('Could not record a download.');
    return {
      status: 503,
      body: { error: 'Something went wrong on our side. Please try again in a moment.' },
    };
  }

  // The link goes out at most once per address per hour, so the form cannot be used to flood
  // someone. A second request in that hour is told the first email is already on its way.
  if (recorded.emailedRecently) {
    return { status: 200, body: { pending: true, emailed: false } };
  }
  return {
    status: 200,
    body: { pending: true, emailed: true },
    email: {
      to: request.email,
      name: request.name,
      os: request.os,
      unsubscribeToken: recorded.unsubscribeToken,
      verifyToken: recorded.verifyToken,
      downloadId: recorded.downloadId,
      timeZone: resolveTimeZone(request.timeZone),
    },
  };
}
