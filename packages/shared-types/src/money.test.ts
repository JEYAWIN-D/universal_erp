import { describe, it, expect } from 'vitest';
import { Money } from './money.js';

describe('Money value object (D-7)', () => {
  it('avoids floating point inaccuracy on 0.1 + 0.2', () => {
    const a = Money.of('0.1000', 'INR');
    const b = Money.of('0.2000', 'INR');
    expect(a.add(b).toFixed()).toBe('0.3000');
  });

  it('multiplies quantity by rate with half-up rounding to 4 decimals', () => {
    const price = Money.of('123.4567', 'INR');
    const total = price.multiply('3.500000');
    expect(total.toFixed()).toBe('432.0985');
  });

  it('rejects currency mismatches', () => {
    const inr = Money.of('100', 'INR');
    const usd = Money.of('100', 'USD');
    expect(() => inr.add(usd)).toThrow(/Currency mismatch/);
  });
});
