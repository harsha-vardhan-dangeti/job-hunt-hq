import { describe, expect, it } from 'vitest';
import { atsFor, factCheck, resumeState, resumeText } from '../components/resume';
import { JD, MASTER, tailored } from './fixtures';

describe('factCheck', () => {
  it('passes a resume built only from the master', () => {
    expect(factCheck(tailored(), MASTER)).toEqual([]);
  });

  it('flags a skill the master does not contain', () => {
    const r = tailored({ skills: [{ group: 'Infra', items: ['Python', 'Kubernetes'] }] });
    expect(factCheck(r, MASTER)).toEqual(['Kubernetes']);
  });

  it('accepts a broader name for something the master names', () => {
    // pgvector in the master backs "Vector databases".
    const r = tailored({ skills: [{ group: 'Data', items: ['Vector databases'] }] });
    expect(factCheck(r, MASTER)).toEqual([]);
  });

  it('flags an employer or job title the master does not contain', () => {
    const r = tailored({
      experience: [{ title: 'Staff Engineer', company: 'Globex', bullets: [] }],
    });
    expect(factCheck(r, MASTER)).toEqual(expect.arrayContaining(['Globex', 'Staff Engineer']));
  });

  it('flags a number the master does not contain', () => {
    const r = tailored({ summary: 'Backend engineer who cut costs by 65%.' });
    expect(factCheck(r, MASTER)).toEqual(['65%']);
  });

  it('flags an inflated figure', () => {
    const r = tailored({
      experience: [
        { title: 'Software Engineer', company: 'Acme Corp', bullets: ['Built FastAPI services handling 5M requests a day'] },
      ],
    });
    expect(factCheck(r, MASTER)).toEqual(['5M']);
  });

  it('compares whole numbers, so "40%" does not vouch for "4"', () => {
    const master = MASTER.replace('4 years', 'several years');
    const r = tailored({ summary: 'Backend engineer with 4 years building Python services.' });
    expect(factCheck(r, master)).toEqual(['4']);
  });

  it('ignores years, which are dates rather than claims', () => {
    const r = tailored({ summary: 'Backend engineer since 2019 building Python services.' });
    expect(factCheck(r, MASTER)).toEqual([]);
  });

  it('checks project bullets too', () => {
    const r = tailored({ projects: [{ name: 'Side project', bullets: ['Served 10k users'] }] });
    expect(factCheck(r, MASTER)).toEqual(['10k']);
  });

  it('returns nothing to check without a resume or a master', () => {
    expect(factCheck(null, MASTER)).toEqual([]);
    expect(factCheck(tailored(), '')).toEqual([]);
  });
});

describe('atsFor', () => {
  const job = { jd: JD, role: 'Backend Engineer', resume: tailored() };

  it('scores the tailored resume and the master against the same job', () => {
    const { tailored: t, master } = atsFor(job, MASTER);
    expect(t.score).toBeGreaterThan(0);
    expect(master.score).toBeGreaterThan(0);
  });

  it('scores a draft passed in place of the saved resume', () => {
    const draft = tailored({ skills: [{ group: 'Infra', items: ['Kubernetes'] }] });
    expect(atsFor(job, MASTER, draft).tailored.unbacked.map((u) => u.term)).toContain('Kubernetes');
  });

  it('scores nothing without a master resume', () => {
    expect(atsFor(job, '')).toEqual({ tailored: null, master: null });
  });
});

describe('resumeText', () => {
  it('writes one fact per line with section headings', () => {
    const text = resumeText(tailored());
    expect(text).toContain('SKILLS\nBackend: Python, FastAPI, PostgreSQL, Vector databases');
    expect(text).toContain('Software Engineer, Acme Corp | 2021 - Present');
    expect(text).toContain('- Cut p95 latency by 40% with PostgreSQL indexes');
  });
});

describe('resumeState', () => {
  it('is stale once the master changes after the resume was written', () => {
    const j = { resume: { ...tailored(), basedOn: '2026-11-01' } };
    expect(resumeState(j, { updatedOn: '2026-11-20' })).toBe('stale');
    expect(resumeState(j, { updatedOn: '2026-10-20' })).toBe('ready');
  });

  it('is stalled when a request sits for over half an hour', () => {
    const old = new Date(Date.now() - 31 * 60 * 1000).toISOString();
    expect(resumeState({ resumeRequestedOn: old })).toBe('stalled');
    expect(resumeState({ resumeRequestedOn: new Date().toISOString() })).toBe('requested');
  });
});
