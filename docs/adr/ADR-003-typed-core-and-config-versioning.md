# ADR-003: Typed Core with Governed Flexibility & Versioned Configuration

- **Status:** Accepted
- **Date:** 2026-12-09
- **References:** D-3, D-5, D-6

## Context
Clients across 11 industries need tailored fields, labels, workflows, and wage formulas, but schemaless JSON blobs break financial integrity, reporting, and performance.

## Decision
Adopt a **3-Tier Data & Configuration Model**:
1. **Tier 1 (Typed Core):** Fixed relational tables for all core transactions (POs, invoices, stock, journals, payroll). Never JSON blobs.
2. **Tier 2 (Configuration):** Controls labels, visibility, mandatory flags, defaults, bounded validations, workflows, numbering, print layouts, and report columns.
3. **Tier 3 (Custom Fields):** `custom_field_definition` + typed value columns (`value_text`, `value_number`, `value_date`, `value_bool`, `value_ref`). Core posting/stock/payroll logic never depends on custom fields.
4. **Versioning:** Published `config_version` records are immutable; documents store `config_version_id`. Rollback publishes a new copy.
5. **Safe Formulas:** Wage and report formulas use a restricted AST parser with whitelisted functions and `decimal.js` (never `eval`/`Function`).

## Consequences
- **Positive:** Zero per-client DDL migrations; strong typing and indexing; safe customization.
- **Negative:** Requires a dynamic form renderer on the frontend and a custom expression parser package.
