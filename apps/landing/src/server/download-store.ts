import 'server-only';
import { Arch, Os } from '@/generated/prisma/enums';
import { getDb } from './db';
import type { DownloadStore } from './downloads';
import type { PurgeStore } from './purge';
import type { VerifyStore } from './verify';

/** A person is emailed at most once in this long. */
const EMAIL_WINDOW_MS = 60 * 60 * 1000;

const OS = { windows: Os.WINDOWS, macos: Os.MACOS, linux: Os.LINUX } as const;
const ARCH = { x64: Arch.X64, arm64: Arch.ARM64 } as const;
const OS_BACK = { WINDOWS: 'windows', MACOS: 'macos', LINUX: 'linux' } as const;
const ARCH_BACK = { X64: 'x64', ARM64: 'arm64' } as const;

/** The real store: people and downloads in Postgres. */
export function prismaDownloadStore(): DownloadStore {
  return {
    async countRecent(ipHash, since) {
      return getDb().download.count({ where: { ipHash, createdAt: { gte: since } } });
    },

    async record(entry) {
      const db = getDb();
      const person = await db.person.upsert({
        where: { email: entry.email },
        create: { email: entry.email, name: entry.name, updatesOptIn: entry.updatesOptIn },
        // Asking again never turns notices off. Opting in again clears an old unsubscribe.
        update: {
          name: entry.name,
          // Someone from before confirming existed is asked once they download again.
          needsVerification: true,
          ...(entry.updatesOptIn ? { updatesOptIn: true, unsubscribedAt: null } : {}),
        },
      });
      const emailed = await db.download.findFirst({
        where: {
          personId: person.id,
          emailSentAt: { gte: new Date(Date.now() - EMAIL_WINDOW_MS) },
        },
        select: { id: true },
      });

      // One waiting request per person. Asking again before confirming changes that request, so a
      // person who tries twice is still one download once they confirm.
      const choice = {
        os: OS[entry.os],
        arch: entry.arch === null ? null : ARCH[entry.arch],
        format: entry.format,
        version: entry.version,
        ipHash: entry.ipHash,
        userAgent: entry.userAgent,
      };
      const waiting = await db.download.findFirst({
        where: { personId: person.id, confirmedAt: null },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      const download =
        waiting === null
          ? await db.download.create({
              data: { personId: person.id, ...choice },
              select: { id: true },
            })
          : await db.download.update({
              where: { id: waiting.id },
              data: choice,
              select: { id: true },
            });

      return {
        downloadId: download.id,
        unsubscribeToken: person.unsubscribeToken,
        verifyToken: person.verifyToken,
        emailedRecently: emailed !== null,
      };
    },

    async markEmailSent(downloadId) {
      await getDb().download.update({
        where: { id: downloadId },
        data: { emailSentAt: new Date() },
      });
    },
  };
}

/** Confirms an address and the person's latest request, and hands back what they asked for. */
export function prismaVerifyStore(): VerifyStore {
  return {
    async verify(token) {
      const db = getDb();
      const person = await db.person.findUnique({
        where: { verifyToken: token },
        include: { downloads: { orderBy: { createdAt: 'desc' }, take: 1 } },
      });
      const latest = person?.downloads[0];
      if (person === null || latest === undefined) return { kind: 'unknown' };

      await db.person.updateMany({
        where: { id: person.id, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      // Only the press that flips the column counts as new, so a double click sends one email and
      // adds one to the count.
      const { count } = await db.download.updateMany({
        where: { id: latest.id, confirmedAt: null },
        data: { confirmedAt: new Date() },
      });

      return {
        kind: 'confirmed',
        request: {
          firstTime: count > 0,
          email: person.email,
          name: person.name,
          updatesOptIn: person.updatesOptIn,
          unsubscribeToken: person.unsubscribeToken,
          downloadId: latest.id,
          askedAt: latest.createdAt,
          os: OS_BACK[latest.os],
          arch: latest.arch === null ? null : ARCH_BACK[latest.arch],
          format: latest.format === 'appimage' || latest.format === 'deb' ? latest.format : null,
          version: latest.version,
        },
      };
    },
  };
}

/** Deletes people who never confirmed. Their downloads go with them. */
export function prismaPurgeStore(): PurgeStore {
  return {
    async deleteUnconfirmed(before) {
      const { count } = await getDb().person.deleteMany({
        where: { needsVerification: true, emailVerifiedAt: null, updatedAt: { lt: before } },
      });
      return count;
    },
  };
}
