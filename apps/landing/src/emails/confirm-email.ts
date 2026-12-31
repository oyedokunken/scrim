import { blendOver, palette } from '@scrim/tokens';
import { escapeHtml } from './escape';
import { logoUrl, type RenderedEmail } from './download-email';

export interface ConfirmEmailInput {
  /** The name the visitor gave. */
  name: string;
  /** "Windows", "macOS" or "Linux". */
  osName: string;
  /** The link that confirms the address and starts the download. */
  confirmUrl: string;
  siteUrl: string;
  /** When the download was asked for, already written for the visitor's time zone. */
  when: string;
  privacyUrl: string;
  unsubscribeUrl: string;
}

// Email cannot use CSS variables, so the palette is spelled out, as in the other emails.
const GREEN = palette.green;
const BUTTER = palette.butter;
const BLACK = palette.black;
const WHITE = palette.white;
const SECONDARY = blendOver(BLACK, WHITE, 0.72);
const RULE = blendOver(BLACK, WHITE, 0.12);
const FONT = "-apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/**
 * The email that holds the download back until the address is proved real. It carries one button.
 * It comes as HTML and as plain text with the same words, and everything the visitor typed is
 * escaped before it goes into the HTML.
 */
export function renderConfirmEmail(input: ConfirmEmailInput): RenderedEmail {
  const subject = 'Confirm your email to download Scrim';
  const first = firstName(input.name);
  const intro = `Press the button to confirm your email address. Your download of Scrim for ${input.osName} starts right after.`;
  const asked = `You asked for this download on ${input.when}.`;
  const button = 'Confirm and download';
  const ignore =
    'The link works for 7 days. If you did not ask for Scrim, ignore this email and we will delete your address.';
  const why =
    'You are getting this email because this address was entered on the Scrim download form. We keep your name and email only to count downloads, as the privacy policy explains.';

  const text = [
    'Scrim',
    '',
    subject,
    '',
    `Hi ${first},`,
    '',
    intro,
    asked,
    '',
    `${button}: ${input.confirmUrl}`,
    '',
    ignore,
    '',
    '--',
    why,
    `Privacy policy: ${input.privacyUrl}`,
    `Unsubscribe from release notices: ${input.unsubscribeUrl}`,
    'Scrim is free and open source.',
    '',
  ].join('\n');

  const paragraph = (content: string) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${BLACK};">${content}</p>`;

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:${BUTTER};font-family:${FONT};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${BUTTER};">
      ${escapeHtml(intro)}
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BUTTER};">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
            <tr>
              <td style="padding:0 0 24px;">
                <img src="${escapeHtml(logoUrl(input.siteUrl))}" width="140" height="44" alt="Scrim" style="display:block;border:0;" />
              </td>
            </tr>
            <tr>
              <td style="background:${WHITE};border:1px solid ${RULE};border-radius:20px;padding:36px 32px;">
                <h1 style="margin:0 0 20px;font-size:30px;line-height:1.15;font-weight:800;letter-spacing:-0.03em;color:${BLACK};">${escapeHtml(subject)}</h1>
                ${paragraph(`Hi ${escapeHtml(first)},`)}
                ${paragraph(escapeHtml(intro))}
                ${paragraph(escapeHtml(asked))}
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;">
                  <tr>
                    <td style="background:${GREEN};border-radius:999px;">
                      <a href="${escapeHtml(input.confirmUrl)}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:800;line-height:1.2;color:${WHITE};text-decoration:none;">${escapeHtml(button)}</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:24px 0 0;font-size:14px;line-height:1.6;color:${SECONDARY};">${escapeHtml(ignore)}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 8px 0;">
                <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:${SECONDARY};">${escapeHtml(why)}</p>
                <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:${SECONDARY};">
                  <a href="${escapeHtml(input.privacyUrl)}" style="color:${GREEN};">Privacy policy</a>
                  &nbsp;&middot;&nbsp;
                  <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:${GREEN};">Unsubscribe from release notices</a>
                </p>
                <p style="margin:0;font-size:13px;line-height:1.6;color:${SECONDARY};">Scrim is free and open source.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
`;

  return { subject, text, html };
}
