import { describe, expect, it } from 'vitest';
import { learningRoadmap, marketSignals } from './impact.js';

describe('learning loop', () => {
  it('turns repeated unconfirmed market skills into ordered, evidence-backed steps', () => {
    const signals = marketSignals([
      { id: 'a', description: 'Required skills: React, GraphQL' },
      { id: 'b', description: 'Required skills: GraphQL' },
    ], { skills: ['React'], locations: [], exclusions: [], name: 'Candidate', email: 'candidate@example.test' });
    expect(learningRoadmap(signals)).toMatchObject([{ skill: 'GraphQL', priority: 1, steps: expect.arrayContaining([expect.stringContaining('GraphQL')]) }]);
  });
});
