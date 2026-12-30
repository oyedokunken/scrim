import { after } from 'next/server';
import { prismaDownloadStore } from '@/server/download-store';
import { checkDomainMail } from '@/server/email-check';
import { MAX_BODY_BYTES, handleDownloadRequest } from '@/server/downloads';
import { getServerEnv, isLocalSite } from '@/server/env';
import { getTransport } from '@/server/mail';
import { fetchLatestRelease } from '@/server/releases';
import { sendConfirmEmail } from '@/server/send-download-email';
import { siteConfig } from '@/site.config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Takes a download request and emails a confirm link. It never answers with the file: that comes
 * from `/api/verify`, after the visitor opens the link. All the logic is in `server/downloads`.
 */
export async function POST(request: Request): Promise<Response> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > MAX_BODY_BYTES) {
    return Response.json({ error: 'That request is too large.' }, { status: 413 });
  }

  const env = getServerEnv();
  const store = prismaDownloadStore();
  const result = await handleDownloadRequest(
    { headers: request.headers, bodyText: await request.text() },
    {
      store,
      getRelease: () => fetchLatestRelease(),
      // Test and development addresses such as ada@example.com have no mail server, so the DNS
      // check runs only on the public site.
      ...(isLocalSite(env.SITE_URL)
        ? {}
        : { checkEmailDomain: (domain: string) => checkDomainMail(domain) }),
      ipSecret: env.IP_HASH_SECRET,
      siteOrigin: new URL(env.SITE_URL).origin,
      log: (message) => {
        console.warn(message);
      },
    },
  );

  // The email goes out after the response, so the visitor never waits on the mail provider. A
  // failed email is logged without any personal data, and the visitor can ask again, because the
  // hourly limit only counts emails that were sent.
  const job = result.email;
  if (job !== undefined) {
    after(async () => {
      try {
        await sendConfirmEmail(job, {
          mail: getTransport(),
          from: env.MAIL_FROM,
          replyTo: siteConfig.contactInbox,
          siteUrl: env.SITE_URL,
          markSent: (downloadId) => store.markEmailSent(downloadId),
        });
      } catch {
        console.warn('Could not send the confirm email.');
      }
    });
  }

  return Response.json(result.body, {
    status: result.status,
    headers: { 'Cache-Control': 'no-store' },
  });
}
