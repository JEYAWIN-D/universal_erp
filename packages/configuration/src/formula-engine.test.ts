import { describe, it, expect } from 'vitest';
import { evaluateSafeFormula } from './formula-engine.js';

describe('Safe Formula Engine (D-6)', () => {
  it('evaluates piece-rate and overtime formulas with decimal precision', () => {
    const out = evaluateSafeFormula('ROUND(kg_plucked * rate_per_kg + IF(kg_plucked > 25, bonus, 0), 2)', {
      kg_plucked: '32.5',
      rate_per_kg: '18.50',
      bonus: '75',
    });
    expect(out).toBe('676.2500');
  });

  it('rejects non-whitelisted functions and code injection attempts', () => {
    expect(() => evaluateSafeFormula('eval(1+1)', {})).toThrow(/not whitelisted/);
    expect(() => evaluateSafeFormula('process.exit(1)', {})).toThrow(/Illegal character/);
  });
});
