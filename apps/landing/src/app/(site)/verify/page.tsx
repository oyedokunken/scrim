import type { Metadata } from 'next';
import { z } from 'zod';
import styles from './verify.module.css';
import { VerifyForm } from './verify-form';

// A page people reach from an email. It has no use in search results.
export const metadata: Metadata = {
  title: 'Confirm your email',
  description: 'Confirm the email address you gave when you downloaded Scrim.',
  robots: { index: false, follow: false },
};

const tokenSchema = z.uuid();

/**
 * Asks for a press of a button before it confirms anyone. Opening this page changes nothing,
 * because mail scanners open every link in a message. Only the button does the work.
 */
export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const parsed = tokenSchema.safeParse(Array.isArray(token) ? token[0] : token);

  return (
    <section className={`container ${styles.page}`} aria-labelledby="verify-title">
      <h1 id="verify-title" className={styles.title}>
        Confirm your email
      </h1>
      {parsed.success ? (
        <VerifyForm token={parsed.data} />
      ) : (
        <p className="lead">
          That confirm link is not complete. Open the link in your email again, or download Scrim
          again to get a new one.
        </p>
      )}
    </section>
  );
}
