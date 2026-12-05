import { describe, expect, it } from 'vitest';
import { renderUpdateEmail, type UpdateEmailInput } from '@/emails/update-email';

const base: UpdateEmailInput = {
  name: 'Anjy Ade',
  version: '1.1.4',
  fixes: ['A voice no longer breaks up in a recording.'],
  siteUrl: 'https://www.usescrim.app',
  privacyUrl: 'https://www.usescrim.app/privacy',
  unsubscribeUrl: 'https://www.usescrim.app/unsubscribe?token=abc',
  supportUrl: 'https://buymeamalt.com/@oyedokunken',
  links: [{ name: 'WhatsApp', href: 'https://wa.me/2348028134942' }],
  linkedinUrl: 'https://www.linkedin.com/in/oyedokunken',
  repoUrl: 'https://github.com/oyedokunken/scrim',
};

describe('renderUpdateEmail', () => {
  it('names the version, the fixes and how to update, in both formats', () => {
    const { subject, text, html } = renderUpdateEmail(base);
    expect(subject).toBe('A New Version of Scrim is Available!');
    for (const body of [text, html]) {
      expect(body).toContain('v1.1.4');
      expect(body).toContain('A voice no longer breaks up in a recording.');
      expect(body).toContain('Check for updates');
      expect(body).toContain('Hello Anjy');
    }
    expect(html).toContain('https://wa.me/2348028134942');
    expect(html).toContain('Be a contributor');
    expect(html).toContain('https://github.com/oyedokunken/scrim');
    expect(html).toContain('Hiya, your app just got an upgrade');
    expect(text).toContain('Be a contributor');
    expect(html).toContain('unsubscribe?token=abc');
  });

  it('escapes what a person typed', () => {
    const { html } = renderUpdateEmail({ ...base, name: '<img src=x onerror=alert(1)>' });
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img');
  });
});
