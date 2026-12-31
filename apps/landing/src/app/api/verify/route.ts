import { after } from 'next/server';
import { prismaVerifyStore } from '@/server/download-store';
import { getServerEnv } from '@/server/env';
import { getTransport } from '@/server/mail';
import { fetchLatestRelease } from '@/server/releases';
import { sendDownloadEmailJob, sendOwnerNote } from '@/server/send-download-email';
import { siteConfig } from '@/site.config';
import { handleVerify } from '@/server/verify';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Confirms an email address and answers with the file to download. There is no GET, on purpose. */
export async function POST(request: Request): Promise<Response> {
  const env = getServerEnv();
  const result = await handleVerify(
    { headers: request.headers, bodyText: await request.text() },
    {
      store: prismaVerifyStore(),
      getRelease: () => fetchLatestRelease(),
      releasesUrl: siteConfig.releasesUrl,
      siteOrigin: new URL(env.SITE_URL).origin,
      log: (message) => {
        console.warn(message);
      },
    },
  );

  // Both emails go out after the response, and only the first time a request is confirmed. The
  // owner is told now, once an address has proved it is real, and the visitor gets the file link
  // and the first run help in their inbox as well.
  const { note, email } = result;
  if (note !== undefined && email !== undefined) {
    after(async () => {
      try {
        await sendDownloadEmailJob(email, {
          mail: getTransport(),
          from: env.MAIL_FROM,
          replyTo: siteConfig.contactInbox,
          siteUrl: env.SITE_URL,
          markSent: () => Promise.resolve(),
        });
      } catch {
        console.warn('Could not send the download email.');
      }
      try {
        await sendOwnerNote(note, {
          mail: getTransport(),
          from: env.MAIL_FROM,
          to: siteConfig.contactInbox,
          siteUrl: env.SITE_URL,
        });
      } catch {
        console.warn('Could not send the owner note.');
      }
    });
  }

  return Response.json(result.body, {
    status: result.status,
    headers: { 'Cache-Control': 'no-store' },
  });
}
