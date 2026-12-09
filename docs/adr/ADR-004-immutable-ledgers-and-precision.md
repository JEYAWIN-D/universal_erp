# ADR-004: Immutable Ledgers, Decimal Precision, and Gap-Free Numbering

- **Status:** Accepted
- **Date:** 2026-12-09
- **References:** D-7, D-8, D-9, D-10

## Context
Financial and inventory records must be auditable, mathematically exact, and immune to race conditions.

## Decision
1. **Precision:** `NUMERIC(19,4)` for money (with `currency_code`), `NUMERIC(18,6)` for quantities, `NUMERIC(18,8)` for rates. Application arithmetic uses `decimal.js` via `Money`/`Quantity` value objects; floats are forbidden.
2. **Single Writer & Immutability:** `PostingService` is the sole writer of `journal_entries`/`journal_lines` and `stock_ledger_entries`. `UPDATE` and `DELETE` are revoked and blocked by DB triggers; corrections require reversals.
3. **DB-Enforced Balance & Period Locks:** Deferred constraint trigger enforces `SUM(debit) = SUM(credit)`; period lock trigger blocks posting to closed/locked periods.
4. **Concurrency & Numbering:** `number_series` and `stock_balances` use `SELECT ... FOR UPDATE` inside the posting transaction; documents use `version` + `If-Match` optimistic locking and `Idempotency-Key`.

## Consequences
- **Positive:** Audit-grade financial integrity and zero overselling or duplicate statutory numbers.
- **Negative:** Row locks on hot number series/stock rows require keeping posting transactions short and focused.
