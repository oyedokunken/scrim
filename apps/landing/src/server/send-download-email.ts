import 'server-only';
import { renderConfirmEmail } from '@/emails/confirm-email';
import { renderDownloadEmail } from '@/emails/download-email';
import { renderOwnerEmail } from '@/emails/owner-email';
import { siteConfig } from '@/site.config';
import { formatEmailDate, OWNER_TIME_ZONE } from '@/lib/email-date';
import { SYSTEMS } from '@/lib/systems';
import type { ConfirmJob, EmailJob, OwnerNoteJob } from './downloads';
import type { MailTransport } from './mail';
import { sendEmail } from './mail';

export interface SendJobDeps {
  mail: MailTransport;
  from: string;
  replyTo: string;
  /** The site's public origin, for the privacy and unsubscribe links. */
  siteUrl: string;
  /** The moment the email is written for. Tests set it. */
  now?: () => Date;
  /** Called after the message is accepted, so the hourly limit can see it. */
  markSent: (downloadId: string) => Promise<void>;
}

/** The link in the confirm email that confirms the address and starts the download. */
export function verifyUrl(siteUrl: string, token: string): string {
  return `${siteUrl}/verify?token=${encodeURIComponent(token)}`;
}

/** The link in every email that unsubscribes a person from release notices. */
export function unsubscribeUrl(siteUrl: string, token: string): string {
  return `${siteUrl}/unsubscribe?token=${encodeURIComponent(token)}`;
}

/**
 * Builds and sends the email that holds a download back until the address is confirmed. It marks
 * the download as emailed once the provider accepts it, so the hourly limit can see it. It throws
 * if the provider refuses the message.
 */
export async function sendConfirmEmail(job: ConfirmJob, deps: SendJobDeps): Promise<void> {
  const system = SYSTEMS.find((candidate) => candidate.os === job.os);
  const link = unsubscribeUrl(deps.siteUrl, job.unsubscribeToken);

  const email = renderConfirmEmail({
    name: job.name,
    osName: system?.name ?? job.os,
    confirmUrl: verifyUrl(deps.siteUrl, job.verifyToken),
    siteUrl: deps.siteUrl,
    when: formatEmailDate(deps.now?.() ?? new Date(), job.timeZone),
    privacyUrl: `${deps.siteUrl}/privacy`,
    unsubscribeUrl: link,
  });

  await sendEmail(deps.mail, {
    to: job.to,
    from: deps.from,
    replyTo: deps.replyTo,
    email,
    unsubscribeUrl: link,
  });
  await deps.markSent(job.downloadId);
}

/**
 * Builds and sends the thank you email for one download. It throws if the provider refuses the
 * message, and the caller turns that into a log line without personal data.
 */
export async function sendDownloadEmailJob(job: EmailJob, deps: SendJobDeps): Promise<void> {
  const system = SYSTEMS.find((candidate) => candidate.os === job.os);
  const link = unsubscribeUrl(deps.siteUrl, job.unsubscribeToken);

  const email = renderDownloadEmail({
    name: job.name,
    osName: system?.name ?? job.os,
    direct: job.direct,
    filename: job.filename,
    version: job.version,
    url: job.url,
    help: system?.help ?? [],
    siteUrl: deps.siteUrl,
    when: formatEmailDate(deps.now?.() ?? new Date(), job.timeZone),
    privacyUrl: `${deps.siteUrl}/privacy`,
    unsubscribeUrl: link,
    supportUrl: siteConfig.maltUrl,
  });

  await sendEmail(deps.mail, {
    to: job.to,
    from: deps.from,
    replyTo: deps.replyTo,
    email,
    unsubscribeUrl: link,
  });
  await deps.markSent(job.downloadId);
}

export interface OwnerNoteDeps {
  mail: MailTransport;
  from: string;
  /** The inbox that gets the note. */
  to: string;
  siteUrl: string;
  now?: () => Date;
}

const CHIPS = { x64: '64 bit Intel', arm64: 'Apple Silicon or Arm' } as const;

/**
 * Tells the owner someone downloaded Scrim and confirmed their address. It has no unsubscribe
 * link.
 */
export async function sendOwnerNote(job: OwnerNoteJob, deps: OwnerNoteDeps): Promise<void> {
  const system = SYSTEMS.find((candidate) => candidate.os === job.os);
  const when = formatEmailDate(job.downloadedAt ?? deps.now?.() ?? new Date(), OWNER_TIME_ZONE);
  const email = renderOwnerEmail({
    name: job.name,
    email: job.to,
    osName: system?.name ?? job.os,
    chip: job.arch === null ? '' : CHIPS[job.arch],
    version: job.version,
    filename: job.filename ?? '',
    direct: job.direct ?? false,
    updatesOptIn: job.updatesOptIn,
    when,
    siteUrl: deps.siteUrl,
    verified: job.verified ?? false,
  });
  await sendEmail(deps.mail, { to: deps.to, from: deps.from, replyTo: job.to, email });
}
