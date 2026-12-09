import { Injectable } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { newUuidV7, type TenantTransactionClient } from '@custom-erp/db';
import { NumberSeriesService } from '../config/number-series.service.js';
import { DomainValidationException } from '../../common/problem-details.filter.js';

export interface JournalLineInput {
  accountId: string;
  currencyCode: string;
  debit: string;
  credit: string;
  fxRate?: string;
}

export interface PostJournalInput {
  tenantId: string;
  companyId: string;
  fiscalYearId: string;
  periodId: string;
  sourceDocType: string;
  sourceDocId: string;
  postingDate: Date;
  description: string;
  actorId: string;
  lines: JournalLineInput[];
}

/**
 * Sole writer of immutable journal_entries and journal_lines (D-8).
 */
@Injectable()
export class PostingService {
  constructor(private readonly numberSeries: NumberSeriesService) {}

  async postJournal(tx: TenantTransactionClient, input: PostJournalInput) {
    if (input.lines.length < 2) {
      throw new DomainValidationException('A journal entry requires at least two lines.');
    }

    let totalDebitBase = new Decimal(0);
    let totalCreditBase = new Decimal(0);

    const preparedLines = input.lines.map((line, idx) => {
      const fx = new Decimal(line.fxRate ?? '1');
      const debit = new Decimal(line.debit);
      const credit = new Decimal(line.credit);
      const debitBase = debit.times(fx).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      const creditBase = credit.times(fx).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

      if (debitBase.gt(0) && creditBase.gt(0)) {
        throw new DomainValidationException(`Journal line ${idx + 1} cannot have both debit and credit > 0.`);
      }
      if (debitBase.isZero() && creditBase.isZero()) {
        throw new DomainValidationException(`Journal line ${idx + 1} must have a positive debit or credit.`);
      }

      totalDebitBase = totalDebitBase.plus(debitBase);
      totalCreditBase = totalCreditBase.plus(creditBase);

      return {
        id: newUuidV7(),
        tenantId: input.tenantId,
        lineNo: idx + 1,
        accountId: line.accountId,
        currencyCode: line.currencyCode,
        debit: debit.toFixed(4),
        credit: credit.toFixed(4),
        fxRate: fx.toFixed(8),
        debitBase: debitBase.toFixed(4),
        creditBase: creditBase.toFixed(4),
      };
    });

    if (!totalDebitBase.eq(totalCreditBase)) {
      throw new DomainValidationException(
        `Journal entry is unbalanced: debit ${totalDebitBase.toFixed(4)} != credit ${totalCreditBase.toFixed(4)}.`,
        undefined,
        'UNBALANCED_JOURNAL',
      );
    }

    const journalNumber = await this.numberSeries.allocateNext(tx, {
      tenantId: input.tenantId,
      companyId: input.companyId,
      documentType: 'JOURNAL_ENTRY',
      fiscalYearId: input.fiscalYearId,
    });

    const entryId = newUuidV7();
    const entry = await tx.journalEntry.create({
      data: {
        id: entryId,
        tenantId: input.tenantId,
        companyId: input.companyId,
        periodId: input.periodId,
        journalNumber,
        sourceDocType: input.sourceDocType,
        sourceDocId: input.sourceDocId,
        postingDate: input.postingDate,
        description: input.description,
        createdBy: input.actorId,
        lines: {
          create: preparedLines,
        },
      },
      include: { lines: true },
    });

    return entry;
  }
}
