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
      const download = await db.download.create({
        data: {
          personId: person.id,
          os: OS[entry.os],
          arch: entry.arch === null ? null : ARCH[entry.arch],
          version: entry.version,
          ipHash: entry.ipHash,
          userAgent: entry.userAgent,
        },
        select: { id: true },
      });
      return {
        downloadId: download.id,
        unsubscribeToken: person.unsubscribeToken,
        verifyToken: person.emailVerifiedAt === null ? person.verifyToken : null,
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

const OS_BACK = { WINDOWS: 'windows', MACOS: 'macos', LINUX: 'linux' } as const;
const ARCH_BACK = { X64: 'x64', ARM64: 'arm64' } as const;

/** Confirms an address, once, and hands back what the owner's note needs. */
export function prismaVerifyStore(): VerifyStore {
  return {
    async verify(token) {
      const db = getDb();
      const person = await db.person.findUnique({
        where: { verifyToken: token },
        include: { downloads: { orderBy: { createdAt: 'desc' }, take: 1 } },
      });
      if (person === null) return { kind: 'unknown' };
      if (person.emailVerifiedAt !== null) return { kind: 'already' };

      // Only the request that flips the column sends the note, so a double click cannot send two.
      const { count } = await db.person.updateMany({
        where: { id: person.id, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      if (count === 0) return { kind: 'already' };

      const latest = person.downloads[0];
      return {
        kind: 'verified',
        note: {
          to: person.email,
          name: person.name,
          os: latest === undefined ? 'windows' : OS_BACK[latest.os],
          arch: latest?.arch == null ? null : ARCH_BACK[latest.arch],
          updatesOptIn: person.updatesOptIn,
          version: latest?.version ?? '',
          verified: true,
          ...(latest === undefined ? {} : { downloadedAt: latest.createdAt }),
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
