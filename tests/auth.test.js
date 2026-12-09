import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// No browser session in these tests: no cookies, no signed-in Google account.
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('../lib/session', () => ({ sessionEmail: async () => null }));

// Configure the Google sign-in gate the way production is: the Supabase URL and
// publishable key are read once at import, so set them before importing.
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';

const { isAgent, canWrite } = await import('../lib/auth');
const { allowedEmails, isAllowedEmail, timingSafeEqual, gateConfigured } = await import('../lib/gate');

const TOKEN = 'test-agent-token-0123456789';
const request = (authorization) =>
  new Request('http://localhost/api/jobs', { headers: authorization ? { authorization } : {} });

beforeEach(() => {
  vi.stubEnv('AGENT_TOKEN', TOKEN);
  vi.stubEnv('ALLOWED_EMAILS', 'Owner@Example.com, second@example.com');
  vi.stubEnv('APP_PASSWORD', '');
});
afterEach(() => vi.unstubAllEnvs());

describe('isAgent', () => {
  it('accepts the bearer token', () => {
    expect(isAgent(request(`Bearer ${TOKEN}`))).toBe(true);
  });

  it.each([
    ['no header', undefined],
    ['a wrong token', 'Bearer not-the-token-000000000'],
    ['the token without "Bearer"', TOKEN],
    ['an empty bearer', 'Bearer '],
  ])('rejects %s', (_, header) => {
    expect(isAgent(request(header))).toBe(false);
  });

  it('rejects everything when no token is configured', () => {
    vi.stubEnv('AGENT_TOKEN', '');
    expect(isAgent(request('Bearer '))).toBe(false);
    expect(isAgent(request('Bearer anything'))).toBe(false);
  });
});

describe('canWrite', () => {
  it('lets the agent write', async () => {
    expect(await canWrite(request(`Bearer ${TOKEN}`))).toBe(true);
  });

  it('refuses a caller with no token and no session', async () => {
    expect(await canWrite(request())).toBe(false);
  });
});

describe('the sign-in allow-list', () => {
  it('reads ALLOWED_EMAILS case-insensitively', () => {
    expect(allowedEmails()).toEqual(['owner@example.com', 'second@example.com']);
    expect(isAllowedEmail('OWNER@example.com')).toBe(true);
    expect(isAllowedEmail('someone@example.com')).toBe(false);
    expect(isAllowedEmail('')).toBe(false);
    expect(isAllowedEmail(null)).toBe(false);
  });

  it('counts as a gate only when something is configured', () => {
    vi.stubEnv('ALLOWED_EMAILS', '');
    // Google sign-in also needs the Supabase URL and key, which these tests don't set.
    expect(gateConfigured()).toBe(false);
    vi.stubEnv('APP_PASSWORD', 'hunter2-but-longer');
    expect(gateConfigured()).toBe(true);
  });
});

describe('timingSafeEqual', () => {
  it('compares strings without short-circuiting', () => {
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
    expect(timingSafeEqual('abc', 'abd')).toBe(false);
    expect(timingSafeEqual('abc', 'abcd')).toBe(false);
    expect(timingSafeEqual('', '')).toBe(true);
  });
});
