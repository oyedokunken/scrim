'use client';

import { Check } from 'lucide-react';
import { useState } from 'react';
import { MaltLink } from '@/components/malt-link';
import type { ConfirmedResponse } from '@/lib/download-request';
import { startDownload } from '@/lib/start-download';
import { SYSTEMS } from '@/lib/systems';
import styles from './verify.module.css';

type Status =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'done'; result: ConfirmedResponse }
  | { kind: 'expired' }
  | { kind: 'failed' };

/**
 * One button that confirms the address behind the token and starts the download. The file is
 * named only in the answer to this press, so it needs a working link from the visitor's inbox.
 */
export function VerifyForm({ token }: { token: string }) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const confirm = async () => {
    setStatus({ kind: 'working' });
    try {
      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (!response.ok) {
        setStatus({ kind: response.status === 404 ? 'expired' : 'failed' });
        return;
      }
      const result = (await response.json()) as ConfirmedResponse;
      setStatus({ kind: 'done', result });
      if (result.download.direct) {
        startDownload(result.download.url, result.download.filename);
      }
    } catch {
      setStatus({ kind: 'failed' });
    }
  };

  if (status.kind === 'done') {
    const { download, os } = status.result;
    const system = SYSTEMS.find((candidate) => candidate.os === os);
    return (
      <div className={styles.form}>
        <p className={styles.done} role="status">
          <Check aria-hidden="true" size={22} strokeWidth={3} />
          {download.direct
            ? 'Your email is confirmed. Your download is starting.'
            : 'Your email is confirmed.'}
        </p>
        {download.direct ? (
          <p className="lead">
            {download.filename}
            {download.version === '' ? '' : ` (version ${download.version})`} should begin
            downloading in a moment.{' '}
            <a href={download.url} download={download.filename}>
              Nothing happened? Download again
            </a>
          </p>
        ) : (
          <p className="lead">
            We could not find a file for {system?.name ?? os} to download directly.{' '}
            <a href={download.url} target="_blank" rel="noopener noreferrer">
              Open the Releases page
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>{' '}
            to see every installer.
          </p>
        )}
        {system === undefined ? null : (
          <>
            <h2 className={styles.subtitle}>Getting started on {system.name}</h2>
            <ul className={styles.help}>
              {system.help.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        )}
        <MaltLink className={styles.support} label="Show your Support" icon="heart" />
      </div>
    );
  }

  if (status.kind === 'expired') {
    return (
      <p className="lead" role="alert">
        This confirm link is not valid, or it has expired. Ask for Scrim again on the home page and
        we will send you a new one.
      </p>
    );
  }

  return (
    <div className={styles.form}>
      <p className="lead">
        Press the button to confirm that this email address is yours. Your download starts right
        after.
      </p>
      <button
        type="button"
        className={styles.button}
        disabled={status.kind === 'working'}
        onClick={() => void confirm()}
      >
        {status.kind === 'working' ? 'Confirming...' : 'Confirm and download'}
      </button>
      {status.kind === 'failed' ? (
        <p className={styles.error} role="alert">
          That did not work. Please try again in a moment.
        </p>
      ) : null}
    </div>
  );
}
