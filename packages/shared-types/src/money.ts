import { Decimal } from 'decimal.js';

// Configure global decimal.js precision & rounding policy (D-7: half-up)
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export interface MoneyDTO {
  amount: string;
  currency: string;
}

/**
 * Immutable Money value object backed by decimal.js (D-7).
 * Never uses JS floating-point numbers internally.
 */
export class Money {
  private readonly value: Decimal;
  public readonly currency: string;

  private constructor(value: Decimal, currency: string) {
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new Error(`Invalid ISO-4217 currency code: ${currency}`);
    }
    this.value = value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    this.currency = currency;
  }

  static of(amount: string | Decimal, currency: string): Money {
    return new Money(new Decimal(amount), currency);
  }

  static zero(currency: string): Money {
    return new Money(new Decimal(0), currency);
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.value.plus(other.value), this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.value.minus(other.value), this.currency);
  }

  multiply(factor: string | Decimal): Money {
    return new Money(this.value.times(new Decimal(factor)), this.currency);
  }

  isZero(): boolean {
    return this.value.isZero();
  }

  isNegative(): boolean {
    return this.value.isNegative();
  }

  greaterThan(other: Money): boolean {
    this.assertSameCurrency(other);
    return this.value.gt(other.value);
  }

  equals(other: Money): boolean {
    return this.currency === other.currency && this.value.eq(other.value);
  }

  toFixed(): string {
    return this.value.toFixed(4);
  }

  toDTO(): MoneyDTO {
    return {
      amount: this.toFixed(),
      currency: this.currency,
    };
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new Error(`Currency mismatch: ${this.currency} vs ${other.currency}`);
    }
  }
}
