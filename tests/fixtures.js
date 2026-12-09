/* A made-up master resume and job description, shared by the tests. */

export const MASTER = `Alex Example
alex@example.com | +91 98765 43210

SUMMARY
Backend engineer with 4 years building Python services.

SKILLS
Languages: Python, SQL
Backend: FastAPI, REST APIs, PostgreSQL, pgvector, Docker

EXPERIENCE
Software Engineer, Acme Corp | 2021 - Present
- Built FastAPI services handling 2M requests a day
- Cut p95 latency by 40% with PostgreSQL indexes

EDUCATION
B.Tech, Example University, 2021`;

export const JD = `Senior Backend Engineer. You will build Python and FastAPI services on
PostgreSQL, design REST APIs, and work with vector databases. Python experience
is a must. Kubernetes and Kafka are a plus.`;

/** A tailored resume object, the shape the agent writes on a role. */
export function tailored(overrides = {}) {
  return {
    name: 'Alex Example',
    contact: 'alex@example.com | +91 98765 43210',
    summary: 'Backend engineer with 4 years building Python services.',
    skills: [{ group: 'Backend', items: ['Python', 'FastAPI', 'PostgreSQL', 'Vector databases'] }],
    experience: [
      {
        title: 'Software Engineer',
        company: 'Acme Corp',
        dates: '2021 - Present',
        bullets: ['Built FastAPI services handling 2M requests a day', 'Cut p95 latency by 40% with PostgreSQL indexes'],
      },
    ],
    education: [{ degree: 'B.Tech', school: 'Example University', dates: '2021' }],
    ...overrides,
  };
}
