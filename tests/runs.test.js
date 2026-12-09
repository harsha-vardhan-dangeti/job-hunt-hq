import { describe, expect, it } from 'vitest';
import { applyReport, badReport, newRun, runState, stepsFor, KEEP_RUNS, QUIET_MS } from '../components/runs';
import { markAppliedPatch, markSentPatch } from '../components/model';

const at = (iso) => new Date(iso);

describe('badReport', () => {
  it.each([
    [null, 'Send a JSON object.'],
    [{ step: 'Gmail', status: 'done' }, /short lowercase key/],
    [{ step: 'gmail', status: 'finished' }, /running, done, skipped or failed/],
    [{ step: 'gmail', status: 'done', kind: 'evening' }, /"kind" must be one of/],
  ])('rejects %j', (body, message) => {
    expect(badReport(body)).toMatch(message);
  });

  it('accepts a well-formed report', () => {
    expect(badReport({ kind: 'morning', step: 'tracker', status: 'done', detail: '74 roles' })).toBe('');
  });
});

describe('applyReport', () => {
  const t0 = at('2026-12-09T03:30:00Z');

  it('opens a scheduled run on the first report', () => {
    const [run] = applyReport([], { kind: 'morning', step: 'tracker', status: 'running' }, t0);
    expect(run).toMatchObject({ kind: 'morning', trigger: 'schedule', status: 'running' });
    expect(run.steps).toEqual([expect.objectContaining({ key: 'tracker', status: 'running' })]);
  });

  it('takes over the run the button just started instead of opening another', () => {
    const started = newRun({ kind: 'resume', trigger: 'button', now: t0 });
    const list = applyReport([started], { kind: 'resume', step: 'tracker', status: 'running' }, at('2026-12-09T03:31:00Z'));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: started.id, trigger: 'button', status: 'running' });
  });

  it('ends the running step when the next one starts', () => {
    let list = applyReport([], { kind: 'morning', step: 'tracker', status: 'running' }, t0);
    list = applyReport(list, { step: 'gmail', status: 'running' }, at('2026-12-09T03:32:00Z'));
    const steps = Object.fromEntries(list[0].steps.map((s) => [s.key, s.status]));
    expect(steps).toEqual({ tracker: 'done', gmail: 'running' });
  });

  it('closes the run on "finish" with the summary', () => {
    let list = applyReport([], { kind: 'morning', step: 'tracker', status: 'running' }, t0);
    list = applyReport(list, { step: 'finish', status: 'done', detail: '3 new roles' }, at('2026-12-09T03:50:00Z'));
    expect(list[0]).toMatchObject({ status: 'done', summary: '3 new roles' });
    expect(list[0].steps[0].status).toBe('done');
  });

  it('clips long details so a runaway agent cannot bloat the row', () => {
    const [run] = applyReport([], { kind: 'morning', step: 'tracker', status: 'done', detail: 'x'.repeat(5000) }, t0);
    expect(run.steps[0].detail).toHaveLength(300);
  });

  it(`keeps only the newest ${KEEP_RUNS} runs`, () => {
    let list = [];
    for (let i = 0; i < KEEP_RUNS + 3; i += 1) {
      const t = new Date(t0.getTime() + i * 2 * 60 * 60 * 1000); // two hours apart, so each opens a new run
      list = applyReport(list, { kind: 'morning', step: 'tracker', status: 'done' }, t);
    }
    expect(list).toHaveLength(KEEP_RUNS);
  });
});

describe('runState and stepsFor', () => {
  it('says a run has gone quiet after a long silence', () => {
    const [run] = applyReport([], { kind: 'morning', step: 'search', status: 'running' }, at('2026-12-09T03:30:00Z'));
    const later = Date.parse(run.updatedAt) + QUIET_MS + 1000;
    expect(runState(run, Date.parse(run.updatedAt))).toBe('running');
    expect(runState(run, later)).toBe('quiet');
  });

  it('lists every planned step, pending until reported', () => {
    const [run] = applyReport([], { kind: 'jds', step: 'tracker', status: 'done' }, at('2026-12-09T03:30:00Z'));
    expect(stepsFor(run).map((s) => [s.key, s.status])).toEqual([
      ['tracker', 'done'],
      ['jds', 'pending'],
    ]);
  });
});

// "Sending and applying stay my decision": these patches are what the two
// buttons save, and nothing the agent sends goes through them.
describe('the human-only actions', () => {
  it('Mark sent moves a wishlist role to outreach and schedules a follow-up', () => {
    const patch = markSentPatch({ status: 'wishlist' });
    expect(patch.status).toBe('outreach');
    expect(patch.messagedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(patch.followUpOn > patch.messagedOn).toBe(true);
  });

  it('Mark sent leaves a later stage alone', () => {
    expect(markSentPatch({ status: 'interviewing' }).status).toBe('interviewing');
  });

  it('Mark applied sets the stage and the date', () => {
    expect(markAppliedPatch()).toMatchObject({ status: 'applied', appliedOn: expect.stringMatching(/^\d{4}-/) });
  });
});
