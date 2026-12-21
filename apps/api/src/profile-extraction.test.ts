import { describe, expect, it } from 'vitest';
import { extractProfileSuggestions } from './workspace-features.js';

describe('resume profile extraction', () => {
  it('proposes structured education, academic and project evidence for confirmation', () => {
    const result = extractProfileSuggestions(`
Mira Patel
mira@example.test
B.Tech Computer Science
Graduation year: 2026
CGPA: 8.4/10
Skills: React, TypeScript
Projects:
CareerPilot dashboard built with React
Experience:
Built internal tools for a student team
Internships:
Frontend intern at Example Co
Education:
University of Example
`, ['React']);

    expect(result).toMatchObject({
      name: 'Mira Patel', email: 'mira@example.test', degree: 'B.Tech Computer Science',
      graduationYear: 2026, cgpa: 8.4, projects: 'CareerPilot dashboard built with React',
      experience: 'Built internal tools for a student team', internships: 'Frontend intern at Example Co', skills: ['TypeScript'],
    });
  });

  it('does not replace a confirmed skill with a duplicate suggestion', () => {
    expect(extractProfileSuggestions('Skills: React, Node.js', ['React']).skills).toEqual(['Node.js']);
  });
});
