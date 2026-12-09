import { Injectable } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import type { TenantTransactionClient } from '@custom-erp/db';

export interface TaxComponentResult {
  code: string;
  rate: string;
  amount: string;
}

export interface TaxCalculationResult {
  taxAmount: string;
  components: TaxComponentResult[];
}

/**
 * Country-pack driven TaxEngine (Part 7).
 * Never hardcodes GST or any country tax rate; resolves effective-dated rules from DB.
 */
@Injectable()
export class TaxEngineService {
  async calculateTax(
    tx: TenantTransactionClient,
    params: {
      tenantId: string;
      taxCodeId?: string;
      taxableAmount: string;
      asOfDate: Date;
    },
  ): Promise<TaxCalculationResult> {
    if (!params.taxCodeId) {
      return { taxAmount: '0.0000', components: [] };
    }

    const rule = await tx.taxRule.findFirst({
      where: {
        tenantId: params.tenantId,
        taxCodeId: params.taxCodeId,
        effectiveFrom: { lte: params.asOfDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: params.asOfDate } }],
      },
      orderBy: { effectiveFrom: 'desc' },
    });

    if (!rule) {
      return { taxAmount: '0.0000', components: [] };
    }

    const base = new Decimal(params.taxableAmount);
    const rawComponents = Array.isArray(rule.componentsJson)
      ? (rule.componentsJson as Array<{ code: string; rate: string }>)
      : [{ code: 'TAX', rate: rule.ratePercent.toString() }];

    let totalTax = new Decimal(0);
    const components: TaxComponentResult[] = rawComponents.map((c) => {
      const rate = new Decimal(c.rate);
      const amt = base.times(rate).div(100).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      totalTax = totalTax.plus(amt);
      return { code: c.code, rate: rate.toFixed(4), amount: amt.toFixed(4) };
    });

    return { taxAmount: totalTax.toFixed(4), components };
  }
}
