import { prismaPurgeStore } from '@/server/download-store';
import { getServerEnv } from '@/server/env';
import { isAuthorizedCron, purgeUnconfirmed } from '@/server/purge';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Deletes addresses that were never confirmed. The host's scheduler calls it once a day and sends
 * `Authorization: Bearer <CRON_SECRET>`. It is a GET because that is what the scheduler sends, and
 * it is safe because it needs the secret and with none set it does nothing at all.
 */
export async function GET(request: Request): Promise<Response> {
  const { CRON_SECRET } = getServerEnv();
  if (!isAuthorizedCron(request.headers.get('authorization'), CRON_SECRET)) {
    return Response.json({ error: 'Not allowed.' }, { status: 401 });
  }
  try {
    const removed = await purgeUnconfirmed(prismaPurgeStore());
    return Response.json({ removed }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    console.warn('Could not delete unconfirmed addresses.');
    return Response.json({ error: 'Something went wrong.' }, { status: 500 });
  }
}
