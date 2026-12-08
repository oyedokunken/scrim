import { after } from 'next/server';
import { prismaVerifyStore } from '@/server/download-store';
import { getServerEnv } from '@/server/env';
import { getTransport } from '@/server/mail';
import { sendOwnerNote } from '@/server/send-download-email';
import { siteConfig } from '@/site.config';
import { handleVerify } from '@/server/verify';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Confirms an email address. There is no GET, on purpose. */
export async function POST(request: Request): Promise<Response> {
  const env = getServerEnv();
  const result = await handleVerify(
    { headers: request.headers, bodyText: await request.text() },
    {
      store: prismaVerifyStore(),
      siteOrigin: new URL(env.SITE_URL).origin,
      log: (message) => {
        console.warn(message);
      },
    },
  );

  // The owner is told only now, once an address has proved it is real.
  const note = result.note;
  if (note !== undefined) {
    after(async () => {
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
