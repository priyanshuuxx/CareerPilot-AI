import { describe, expect, it } from 'vitest';
import { hasRole } from './auth.js';

describe('administrative RBAC', () => {
  it('allows administrators to access candidate-scoped capabilities', () => {
    expect(hasRole('admin', 'candidate')).toBe(true);
    expect(hasRole('candidate', 'admin')).toBe(false);
    expect(hasRole('candidate', 'candidate')).toBe(true);
    expect(hasRole(undefined, 'admin')).toBe(false);
  });
});
