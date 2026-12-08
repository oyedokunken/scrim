import { describe, expect, it } from 'vitest';
import { emailDomain, isDisposableDomain } from '@/lib/email-domain';

describe('emailDomain', () => {
  it('takes the part after the last @, lower cased', () => {
    expect(emailDomain('ada@Example.COM')).toBe('example.com');
    expect(emailDomain('"a@b"@example.com')).toBe('example.com');
  });

  it('is empty when there is no @', () => {
    expect(emailDomain('nobody')).toBe('');
  });
});

describe('isDisposableDomain', () => {
  it.each(['mailinator.com', 'YOPMAIL.com', 'guerrillamail.com', 'temp-mail.org'])(
    'refuses %s',
    (domain) => {
      expect(isDisposableDomain(domain)).toBe(true);
    },
  );

  it('refuses a subdomain of a throwaway service', () => {
    expect(isDisposableDomain('inbox.mailinator.com')).toBe(true);
    expect(isDisposableDomain('a.b.yopmail.com')).toBe(true);
  });

  it.each(['gmail.com', 'qq.com', 'example.org', 'notmailinator.com', 'mailinator.com.au', ''])(
    'lets %s through',
    (domain) => {
      expect(isDisposableDomain(domain)).toBe(false);
    },
  );
});
