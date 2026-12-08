'use client';

import { Check } from 'lucide-react';
import { useState } from 'react';
import styles from './verify.module.css';

type Status = 'idle' | 'working' | 'done' | 'expired' | 'failed';

/** One button that confirms the address behind the token, and says what happened. */
export function VerifyForm({ token }: { token: string }) {
  const [status, setStatus] = useState<Status>('idle');

  const confirm = async () => {
    setStatus('working');
    try {
      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (response.ok) setStatus('done');
      else setStatus(response.status === 404 ? 'expired' : 'failed');
    } catch {
      setStatus('failed');
    }
  };

  if (status === 'done') {
    return (
      <p className={styles.done} role="status">
        <Check aria-hidden="true" size={22} strokeWidth={3} />
        Your email is confirmed. Thank you.
      </p>
    );
  }
  if (status === 'expired') {
    return (
      <p className="lead" role="alert">
        This confirm link is not valid, or it has expired. Download Scrim again and we will send you
        a new one.
      </p>
    );
  }

  return (
    <div className={styles.form}>
      <p className="lead">
        Press the button to confirm that this email address is yours. Nothing else changes.
      </p>
      <button
        type="button"
        className={styles.button}
        disabled={status === 'working'}
        onClick={() => void confirm()}
      >
        {status === 'working' ? 'Confirming...' : 'Confirm my email'}
      </button>
      {status === 'failed' ? (
        <p className={styles.error} role="alert">
          That did not work. Please try again in a moment.
        </p>
      ) : null}
    </div>
  );
}
