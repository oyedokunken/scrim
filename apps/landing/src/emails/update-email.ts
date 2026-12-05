import { blendOver, palette } from '@scrim/tokens';
import { escapeHtml } from './escape';
import { logoUrl, type RenderedEmail } from './download-email';

export interface UpdateEmailInput {
  /** The name the person gave when they downloaded. */
  name: string;
  /** The new version without the leading v, for example "1.1.4". */
  version: string;
  /** What changed, one plain sentence each. */
  fixes: readonly string[];
  siteUrl: string;
  privacyUrl: string;
  unsubscribeUrl: string;
  supportUrl: string;
  /** Where to find the owner, in the order they are shown. */
  links: readonly { name: string; href: string }[];
  /** The LinkedIn profile the shoutout points to. */
  linkedinUrl: string;
  /** The source repository, for the contributor button. */
  repoUrl: string;
  /** True when the person ticked the box for release notices. Changes only the footer reason. */
  optedIn: boolean;
}

const GREEN = palette.green;
const BUTTER = palette.butter;
const BLACK = palette.black;
const WHITE = palette.white;
const SECONDARY = blendOver(BLACK, WHITE, 0.72);
const RULE = blendOver(BLACK, WHITE, 0.12);
const TINT = blendOver(GREEN, BUTTER, 0.1);
const FONT = "-apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/**
 * The note that tells someone who downloaded Scrim that a new version is out. HTML and plain text
 * carry the same words, and everything typed by a person is escaped before it reaches the HTML.
 */
export function renderUpdateEmail(input: UpdateEmailInput): RenderedEmail {
  const subject = 'A New Version of Scrim is Available!';
  // The sunglasses face is written as an escape so no emoji character sits in the source.
  const lead = 'Hiya, your app just got an upgrade';
  const leadEmoji = '\u{1F60E}';
  const contribute =
    'I made Scrim open source so that anyone can contribute to it. If you are interested, click the button below to view the repo on GitHub. Open pull requests, report issues, suggest ideas and help make Scrim better for everyone.';
  const first = firstName(input.name);
  const intro = `Kenny here. I just want to let you know that a new version of Scrim has been released. It is tagged v${input.version}.`;
  const fixesLead = 'In this new version, I fixed a few things:';
  const how =
    'Open Scrim, go to the Settings page and click Check for updates. Install it and restart.';
  const shoutout =
    'If you have been enjoying Scrim, do well to give me a shoutout on LinkedIn and I will make a repost. You can also use the button below to pledge your support and make my day.';
  const joy =
    'The joy of every software engineer is to see their solution used in the real world, and I am super glad you found Scrim useful.';
  const signoff = 'Cheers to building epic stuff,';
  const why = input.optedIn
    ? 'You are getting this email because you downloaded Scrim and asked to hear about new versions. We keep your name and email only for that, as the privacy policy explains.'
    : 'You are getting this one time note because you downloaded Scrim and this version fixes a problem people hit. You did not ask for release emails, so this is the only one unless you tick the box on the website. The privacy policy explains what we keep.';

  const text = [
    'Scrim',
    '',
    subject,
    '',
    `${lead} ${leadEmoji}`,
    '',
    `Hello ${first},`,
    '',
    intro,
    '',
    fixesLead,
    ...input.fixes.map((line) => `- ${line}`),
    '',
    'How to update',
    how,
    '',
    'Be a contributor',
    contribute,
    `View the repo on GitHub: ${input.repoUrl}`,
    '',
    shoutout,
    `Show your support: ${input.supportUrl}`,
    `LinkedIn: ${input.linkedinUrl}`,
    '',
    joy,
    '',
    signoff,
    'Kenny',
    ...input.links.map((link) => `${link.name}: ${link.href}`),
    '',
    '--',
    why,
    `Privacy policy: ${input.privacyUrl}`,
    `Unsubscribe from release notices: ${input.unsubscribeUrl}`,
    '',
  ].join('\n');

  const p = (content: string) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${BLACK};">${content}</p>`;
  const h2 = (content: string) =>
    `<h2 style="margin:28px 0 12px;font-size:18px;line-height:1.3;font-weight:800;color:${BLACK};">${escapeHtml(content)}</h2>`;
  const links = input.links
    .map(
      (link) =>
        `<a href="${escapeHtml(link.href)}" style="color:${GREEN};font-weight:700;text-decoration:none;">${escapeHtml(link.name)}</a>`,
    )
    .join('&nbsp;&nbsp;&middot;&nbsp;&nbsp;');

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
      ${escapeHtml(`Scrim v${input.version} is out. Open Settings and click Check for updates.`)}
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
                <p style="margin:0 0 20px;font-size:20px;line-height:1.3;font-weight:800;color:${GREEN};">${escapeHtml(lead)} &#128526;</p>
                ${p(`Hello ${escapeHtml(first)},`)}
                ${p(escapeHtml(intro))}
                ${p(escapeHtml(fixesLead))}
                <ul style="margin:0 0 8px;padding:0 0 0 20px;color:${BLACK};">${input.fixes
                  .map(
                    (item) =>
                      `<li style="margin:0 0 8px;font-size:16px;line-height:1.5;color:${BLACK};">${escapeHtml(item)}</li>`,
                  )
                  .join('')}</ul>
                ${h2('How to update')}
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="background:${TINT};border-left:4px solid ${GREEN};padding:14px 18px;">
                      <p style="margin:0;font-size:15px;line-height:1.55;color:${BLACK};">${escapeHtml(how)}</p>
                    </td>
                  </tr>
                </table>
                ${h2('Be a contributor')}
                ${p(escapeHtml(contribute))}
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;">
                  <tr>
                    <td style="border:2px solid ${GREEN};border-radius:999px;">
                      <a href="${escapeHtml(input.repoUrl)}" style="display:inline-block;padding:12px 26px;font-size:15px;font-weight:800;line-height:1.2;color:${GREEN};text-decoration:none;">View the repo on GitHub</a>
                    </td>
                  </tr>
                </table>
                ${h2('Enjoying Scrim?')}
                ${p(escapeHtml(shoutout))}
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
                  <tr>
                    <td style="background:${GREEN};border-radius:999px;">
                      <a href="${escapeHtml(input.supportUrl)}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:800;line-height:1.2;color:${WHITE};text-decoration:none;">Pledge your support</a>
                    </td>
                  </tr>
                </table>
                ${p(escapeHtml(joy))}
                ${p(`${escapeHtml(signoff)}<br /><strong>Kenny</strong>`)}
                <p style="margin:20px 0 0;padding-top:16px;border-top:1px solid ${RULE};font-size:15px;line-height:1.6;">${links}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 8px 0;">
                <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:${SECONDARY};">${escapeHtml(why)}</p>
                <p style="margin:0;font-size:13px;line-height:1.6;color:${SECONDARY};">
                  <a href="${escapeHtml(input.privacyUrl)}" style="color:${GREEN};">Privacy policy</a>
                  &nbsp;&middot;&nbsp;
                  <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:${GREEN};">Unsubscribe from release notices</a>
                </p>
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
