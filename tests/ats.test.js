import { describe, expect, it } from 'vitest';
import { atsScore, backedPhrase, jdKeywords } from '../components/ats';
import { JD, MASTER } from './fixtures';

const names = (kws) => kws.map((k) => k.term.name);

describe('jdKeywords', () => {
  it('finds the known skills a job description names', () => {
    expect(names(jdKeywords(JD))).toEqual(
      expect.arrayContaining(['Python', 'FastAPI', 'PostgreSQL', 'REST APIs', 'Vector databases', 'Kubernetes', 'Kafka']),
    );
  });

  it('weights a keyword 2 when it is mentioned more than once', () => {
    const byName = Object.fromEntries(jdKeywords(JD).map((k) => [k.term.name, k.weight]));
    expect(byName.Python).toBe(2);
    expect(byName.Kafka).toBe(1);
  });

  it('matches whole words only', () => {
    expect(names(jdKeywords('We use Javascript daily'))).not.toContain('Java');
    expect(names(jdKeywords('Experience with C++ and C#'))).toEqual(expect.arrayContaining(['C++', 'C#']));
  });

  // Go and Express are also English words: only the capitalised name or a
  // specific spelling (golang, express.js) counts.
  it.each(['You will go to the office', 'Be the go-to person', 'Able to express ideas clearly', 'Go to market fast'])(
    'finds no framework or language in "%s"',
    (text) => {
      expect(names(jdKeywords(text))).not.toContain('Go');
      expect(names(jdKeywords(text))).not.toContain('Express');
    },
  );

  it.each([
    ['Services written in Go', 'Go'],
    ['golang microservices', 'Go'],
    ['APIs on Express', 'Express'],
    ['express.js backends', 'Express'],
  ])('finds the language or framework in "%s"', (text, term) => {
    expect(names(jdKeywords(text))).toContain(term);
  });
});

describe('backedPhrase', () => {
  it('accepts a broader name for something the master names', () => {
    // The master names pgvector, which is a vector database.
    expect(backedPhrase('Vector databases', MASTER)).toBe(true);
  });

  it('rejects a skill the master does not back', () => {
    expect(backedPhrase('Kubernetes', MASTER)).toBe(false);
  });

  it('rejects anything when there is no master', () => {
    expect(backedPhrase('Python', '')).toBe(false);
  });
});

describe('atsScore', () => {
  it('returns null with no job description or no resume text', () => {
    expect(atsScore({ text: MASTER, jd: '', role: 'Engineer', master: MASTER })).toBeNull();
    expect(atsScore({ text: '  ', jd: JD, role: 'Engineer', master: MASTER })).toBeNull();
  });

  it('scores between 0 and 100 and its parts add up', () => {
    const r = atsScore({ text: MASTER, jd: JD, role: 'Backend Engineer', master: MASTER });
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.parts.map((p) => p.max)).toEqual([60, 10, 20, 10]);
    const sum = r.parts.reduce((s, p) => s + p.got, 0);
    expect(Math.abs(sum - r.score)).toBeLessThanOrEqual(2); // parts are rounded one by one
  });

  it('lists the keywords the master has and the ones it lacks', () => {
    const r = atsScore({ text: MASTER, jd: JD, role: 'Backend Engineer', master: MASTER });
    expect(r.matched).toEqual(expect.arrayContaining(['Python', 'FastAPI', 'PostgreSQL', 'REST APIs']));
    const missing = Object.fromEntries(r.missing.map((m) => [m.term, m.inMaster]));
    expect(missing.Kubernetes).toBe(false);
    expect(missing.Kafka).toBe(false);
    // The master names pgvector but never says "vector databases": the keyword is
    // missing from the text, and marked as one a tailored resume may truthfully add.
    expect(missing['Vector databases']).toBe(true);
  });

  // The guardrail: a tailored resume can't buy points with skills the master doesn't have.
  it('gives no points for a keyword the master resume does not back', () => {
    const padded = `${MASTER}\nAlso: Kubernetes, Kafka`;
    const honest = atsScore({ text: MASTER, jd: JD, role: 'Backend Engineer', master: MASTER });
    const stuffed = atsScore({ text: padded, jd: JD, role: 'Backend Engineer', master: MASTER });

    expect(stuffed.score).toBe(honest.score);
    expect(stuffed.unbacked.map((u) => u.term)).toEqual(expect.arrayContaining(['Kubernetes', 'Kafka']));
    expect(stuffed.matched).not.toContain('Kubernetes');
  });

  it('counts the same keyword once the master does back it', () => {
    const grownMaster = `${MASTER}\nDeployed services on Kubernetes`;
    const text = `${MASTER}\nDeployed services on Kubernetes`;
    const before = atsScore({ text, jd: JD, role: 'Backend Engineer', master: MASTER });
    const after = atsScore({ text, jd: JD, role: 'Backend Engineer', master: grownMaster });
    expect(after.matched).toContain('Kubernetes');
    expect(after.score).toBeGreaterThan(before.score);
  });

  it('scores the job title words only when both resumes have them', () => {
    const r = atsScore({ text: MASTER, jd: JD, role: 'Senior Backend Engineer, Hyderabad', master: MASTER });
    // "Senior" and the city are noise; "backend" and "engineer" are the title.
    expect(r.title.words).toEqual(['backend', 'engineer']);
    expect(r.title.missing).toEqual([]);
  });

  it('does not take a date range for a phone number', () => {
    const noPhone = MASTER.replace('+91 98765 43210', '');
    const r = atsScore({ text: noPhone, jd: JD, role: 'Engineer', master: MASTER });
    expect(r.checks.find((c) => c.label === 'Email and phone number').ok).toBe(false);
  });

  it('falls back to the resume itself when no master is given', () => {
    const r = atsScore({ text: MASTER, jd: JD, role: 'Engineer' });
    expect(r.unbacked).toEqual([]);
  });
});
