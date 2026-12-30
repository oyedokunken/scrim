'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Download, Mail, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import {
  downloadRequestSchema,
  type PendingResponse,
  type SystemValue,
} from '@/lib/download-request';
import { SYSTEMS } from '@/lib/systems';
import { OsIcon } from '../os-icons';
import { usePlatform } from '../use-platform';
import styles from './download-modal.module.css';

interface DownloadModalProps {
  open: boolean;
  /** A system to preselect, when the button that opened the dialog already names one. */
  initialOs: SystemValue | undefined;
  onClose: () => void;
}

/** What the fields hold while the visitor types. The schema turns it into the request. */
type FormInput = z.input<typeof downloadRequestSchema>;
type FormOutput = z.output<typeof downloadRequestSchema>;

type View =
  | { kind: 'form' }
  | { kind: 'sent'; email: string; emailed: boolean; os: SystemValue; firstName: string };

const GENERIC_ERROR = 'Something went wrong on our side. Please try again in a moment.';

/**
 * Widens a value to "or nothing". The schema says the system is required, but until the visitor
 * picks one the field really is empty, and this lets the code say so honestly.
 */
function orNothing<T>(value: T): T | undefined {
  return value;
}

/**
 * Whether a field has no choice yet. For a group of radio buttons with none checked, the form
 * library reports `null`, not `undefined`, so both count as empty, and so does an empty string.
 */
function hasNoChoice(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}

function systemName(os: SystemValue): string {
  return SYSTEMS.find((system) => system.os === os)?.name ?? os;
}

/**
 * Asks for a name and an email before a download starts, because the site counts downloads. The
 * form is React Hook Form with the same Zod schema the server runs, so the page and the server
 * agree on what is valid. The dialog is the browser's own, so focus stays inside it, Escape
 * closes it and focus goes back to the button that opened it. The visitor's system is picked from
 * their computer, and they can change it.
 */
export function DownloadModal({ open, initialOs, onClose }: DownloadModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const introId = useId();
  const platform = usePlatform();

  const [view, setView] = useState<View>({ kind: 'form' });
  const [formError, setFormError] = useState('');

  const {
    register,
    handleSubmit,
    control,
    setError,
    setFocus,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(downloadRequestSchema),
    defaultValues: {
      name: '',
      email: '',
      ...(initialOs === undefined ? {} : { os: initialOs }),
      format: 'deb',
      updatesOptIn: false,
      website: '',
    },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  const os = orNothing(useWatch({ control, name: 'os' }));
  const detectedOs = platform !== null && platform.os !== 'unsupported' ? platform.os : null;
  const detectedArch = platform?.arch ?? 'unknown';

  // Open and close the browser's dialog to match the `open` prop. The provider mounts a fresh
  // dialog for every opening, so the form always starts empty.
  useEffect(() => {
    const element = dialog.current;
    if (element === null) {
      return;
    }
    if (open && !element.open) {
      element.showModal();
      setFocus('name');
    }
    if (!open && element.open) {
      element.close();
    }
  }, [open, setFocus]);

  // Pick the system from the visitor's computer, unless they or a button already chose one.
  // Apple Silicon is the default for a Mac, because that is every Mac sold in recent years.
  useEffect(() => {
    if (detectedOs !== null && hasNoChoice(getValues('os'))) {
      setValue('os', detectedOs);
    }
    if (hasNoChoice(getValues('arch'))) {
      setValue('arch', detectedArch === 'x64' ? 'x64' : 'arm64');
    }
  }, [detectedOs, detectedArch, getValues, setValue]);

  // After success, move focus to the heading so screen readers announce it.
  useEffect(() => {
    if (view.kind === 'sent') {
      heading.current?.focus();
    }
  }, [view.kind]);

  const onValid = async (data: FormOutput) => {
    setFormError('');
    const request = {
      ...data,
      arch: detectedArch === 'arm64' ? 'arm64' : 'x64',
      // Only used to write the time in the email in the visitor's own zone. It is never stored.
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      // The package choice only means something on Linux.
      format: data.os === 'linux' ? data.format : undefined,
      // Someone asking about a system with no installer is asking to be told when it is ready.
      updatesOptIn: data.os === 'windows' ? data.updatesOptIn : true,
    };

    try {
      const response = await fetch('/api/downloads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });
      const result = (await response.json()) as Partial<PendingResponse> & {
        error?: string;
        fields?: Record<string, string>;
      };
      if (!response.ok) {
        // A message under a field says it all. The general message is for failures that no field
        // explains, such as a busy server or too many tries.
        let underAField = false;
        for (const [field, message] of Object.entries(result.fields ?? {})) {
          if (field === 'name' || field === 'email' || field === 'os') {
            setError(field, { message });
            underAField = true;
          }
        }
        if (!underAField) setFormError(result.error ?? GENERIC_ERROR);
        return;
      }
      // Nothing downloads yet. The file comes after the visitor opens the link in their email.
      setView({
        kind: 'sent',
        email: data.email,
        emailed: result.emailed !== false,
        os: data.os,
        firstName: data.name.split(/\s+/)[0] ?? data.name,
      });
    } catch {
      setFormError(GENERIC_ERROR);
    }
  };

  const describedBy = (field: 'name' | 'email' | 'os') =>
    errors[field] === undefined ? undefined : `${titleId}-${field}-error`;

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={view.kind === 'form' ? introId : undefined}
      onClose={() => {
        if (open) {
          onClose();
        }
      }}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog itself, not on anything inside it.
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={styles.panel}>
        <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
          <X aria-hidden="true" size={20} />
        </button>

        {view.kind === 'form' ? (
          <form
            noValidate
            onSubmit={(event) => void handleSubmit(onValid)(event)}
            className={styles.form}
          >
            <h2 id={titleId} className={styles.title} ref={heading} tabIndex={-1}>
              {os === undefined ? 'Before you download' : `Download Scrim for ${systemName(os)}`}
            </h2>
            <p id={introId} className={styles.intro}>
              We track the number of downloads, so let’s get to know you.
            </p>

            <div className={styles.row}>
              <div className={styles.field}>
                <label htmlFor={`${titleId}-name`} className={styles.visuallyHidden}>
                  Your name
                </label>
                <input
                  id={`${titleId}-name`}
                  type="text"
                  autoComplete="name"
                  placeholder="Your Name"
                  aria-invalid={errors.name === undefined ? undefined : true}
                  aria-describedby={describedBy('name')}
                  {...register('name')}
                />
                {errors.name === undefined ? null : (
                  <p id={`${titleId}-name-error`} className={styles.error}>
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div className={styles.field}>
                <label htmlFor={`${titleId}-email`} className={styles.visuallyHidden}>
                  Your email
                </label>
                <input
                  id={`${titleId}-email`}
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  aria-invalid={errors.email === undefined ? undefined : true}
                  aria-describedby={describedBy('email')}
                  {...register('email')}
                />
                {errors.email === undefined ? null : (
                  <p id={`${titleId}-email-error`} className={styles.error}>
                    {errors.email.message}
                  </p>
                )}
              </div>
            </div>

            <fieldset className={styles.fieldset} aria-describedby={describedBy('os')}>
              <legend>Your machine</legend>
              <div className={styles.choices}>
                {SYSTEMS.map((system) => (
                  <label key={system.os} className={styles.choice}>
                    <input type="radio" value={system.os} {...register('os')} />
                    <OsIcon os={system.os} size={26} />
                    <span>{system.name}</span>
                  </label>
                ))}
              </div>
              {errors.os === undefined ? null : (
                <p id={`${titleId}-os-error`} className={styles.error}>
                  {errors.os.message}
                </p>
              )}
            </fieldset>

            {os === 'linux' ? (
              <fieldset className={styles.fieldset}>
                <legend>Package</legend>
                <div className={styles.inline}>
                  <label className={styles.pill}>
                    <input type="radio" value="deb" {...register('format')} />
                    deb package
                  </label>
                  <label className={styles.pill}>
                    <input type="radio" value="appimage" {...register('format')} />
                    AppImage
                  </label>
                </div>
                <p className={styles.hint}>
                  The deb is for Ubuntu and Debian, and it sets up the sandbox permission that
                  Ubuntu 24.04 asks for. The AppImage runs on most other distributions.
                </p>
              </fieldset>
            ) : null}

            <label className={styles.check}>
              <input type="checkbox" {...register('updatesOptIn')} />
              <span>Email me when a new version is out</span>
            </label>

            {/* A trap for bots. People never see it, so only a bot fills it in. */}
            <div className={styles.trap} aria-hidden="true">
              <label>
                Website
                <input type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
              </label>
            </div>

            {formError === '' ? null : (
              <p className={styles.formError} role="alert">
                {formError}
              </p>
            )}

            <button type="submit" className={styles.submit} disabled={isSubmitting}>
              {os === undefined ? (
                <Download aria-hidden="true" size={20} strokeWidth={2.25} />
              ) : (
                <OsIcon os={os} size={20} />
              )}
              {isSubmitting ? 'Sending your link...' : 'Download'}
            </button>

            <p className={styles.privacy}>
              We email you a link to confirm your address, and your download starts when you open
              it. We collect your name, email and OS type to count the number of downloads.{' '}
              <a href="/privacy" target="_blank" rel="noopener noreferrer">
                Read our privacy policy
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
              .
            </p>
          </form>
        ) : (
          <div className={styles.done}>
            <span className={styles.tick} aria-hidden="true">
              <Mail size={32} strokeWidth={2.5} />
            </span>
            <h2 id={titleId} className={styles.title} ref={heading} tabIndex={-1}>
              Check your email.
            </h2>
            <p className={styles.intro}>
              {view.emailed
                ? `Thanks, ${view.firstName}. We sent a link to ${view.email}. Open it to start your download of Scrim for ${systemName(view.os)}.`
                : `Thanks, ${view.firstName}. We already sent a link to ${view.email} a moment ago. Open it to start your download of Scrim for ${systemName(view.os)}.`}
            </p>
            <p className={styles.intro}>
              It can take a minute to arrive. If you do not see it, look in your spam folder.
            </p>
            <button
              type="button"
              className={styles.again}
              onClick={() => {
                setView({ kind: 'form' });
              }}
            >
              Wrong address? Use a different email
            </button>
            <button type="button" className={styles.submit} onClick={onClose}>
              Close
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
