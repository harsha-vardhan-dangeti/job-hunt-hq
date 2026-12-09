import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/* The API routes, called the way Next.js calls them, with no database
   configured: reads come from seed/jobs.json and writes are refused. */

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('../lib/session', () => ({ sessionEmail: async () => null }));

// Configure the Google sign-in gate the way production is: the Supabase URL and
// publishable key are read once at import, so set them before importing.
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';

const jobs = await import('../app/api/jobs/route');
const job = await import('../app/api/jobs/[id]/route');
const progress = await import('../app/api/agent/progress/route');
const ats = await import('../app/api/ats/route');

const TOKEN = 'test-agent-token-0123456789';
const call = (method, { token, body } = {}) =>
  new Request('http://localhost/api/x', {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = (id) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.stubEnv('AGENT_TOKEN', TOKEN);
  vi.stubEnv('ALLOWED_EMAILS', 'owner@example.com');
});
afterEach(() => vi.unstubAllEnvs());

describe('every route refuses a caller without the token or a session', () => {
  it.each([
    ['GET /api/jobs', () => jobs.GET(call('GET'))],
    ['POST /api/jobs', () => jobs.POST(call('POST', { body: { company: 'X' } }))],
    ['GET /api/jobs/:id', () => job.GET(call('GET'), params('x'))],
    ['PATCH /api/jobs/:id', () => job.PATCH(call('PATCH', { body: { status: 'applied' } }), params('x'))],
    ['DELETE /api/jobs/:id', () => job.DELETE(call('DELETE'), params('x'))],
    ['GET /api/agent/progress', () => progress.GET(call('GET'))],
    ['POST /api/agent/progress', () => progress.POST(call('POST', { body: { step: 'gmail', status: 'running' } }))],
    ['POST /api/ats', () => ats.POST(call('POST', { body: { jobId: 'x' } }))],
  ])('%s → 401', async (_, run) => {
    const res = await run();
    expect(res.status).toBe(401);
  });

  it('refuses a wrong token too', async () => {
    const res = await jobs.GET(call('GET', { token: 'wrong-token-0000000000000' }));
    expect(res.status).toBe(401);
  });
});

describe('with the agent token', () => {
  it('reads the tracker, read-only without a database', async () => {
    const res = await jobs.GET(call('GET', { token: TOKEN }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.jobs)).toBe(true);
    expect(body.readOnly).toBe(true);
  });

  it('refuses writes when no database is configured', async () => {
    const res = await jobs.POST(call('POST', { token: TOKEN, body: { company: 'Acme', role: 'Engineer' } }));
    expect(res.status).toBe(409);
  });

  it('rejects a malformed progress report before touching storage', async () => {
    const res = await progress.POST(call('POST', { token: TOKEN, body: { step: 'Not A Key', status: 'running' } }));
    expect(res.status).toBe(400);
  });

  it('asks for a role id when scoring', async () => {
    const res = await ats.POST(call('POST', { token: TOKEN, body: {} }));
    expect(res.status).toBe(400);
  });
});
