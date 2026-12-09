# Domain & Platform Glossary (`glossary.md`)

Plain-language definitions used consistently in documentation, APIs, database schemas, and UI labels.

| Term | Definition |
| :--- | :--- |
| **Accounting Period** | A bounded date range (typically a calendar month) within a Fiscal Year. Can be `OPEN`, `LOCKED`, or `CLOSED`. |
| **Break-Glass Access** | Time-limited (default 4h), audited, read-only access granted to platform staff with a written reason and ticket ID to inspect a specific tenant's data. |
| **Company** | A legal accounting entity within a Tenant, having its own base currency, fiscal year, chart of accounts, and tax registrations. |
| **Config Version** | An immutable snapshot of a tenant's enabled modules, form layouts, workflows, custom fields, and tax/payroll packs. |
| **Custom Field (Tier 3)** | An administrator-defined field stored in typed columns (`value_text`, `value_number`, etc.) that never alters core posting or stock logic. |
| **Document Chain** | The end-to-end traceability graph linking related documents (e.g., Requisition → RFQ → PO → GRN → Invoice → Payment) via `document_link`. |
| **Fiscal Year** | A 12-month financial reporting period for a Company. |
| **GRN (Goods Receipt Note)** | A warehouse document recording physical receipt of items against a Purchase Order. |
| **Idempotency Key** | A client-generated unique token sent in `Idempotency-Key` to ensure retried create/post requests execute at most once. |
| **Journal Entry** | A balanced double-entry accounting record (`SUM(debit) = SUM(credit)`) written exclusively by `PostingService`. |
| **Maker-Checker** | Segregation-of-duties rule ensuring the user who creates/submits a document cannot be the one who approves it. |
| **Number Series** | A gap-free, row-locked sequence generator per tenant, company, document type, branch, and fiscal year. |
| **Outbox Event** | A domain event written inside the same database transaction as the business mutation, relayed asynchronously to BullMQ by `apps/worker`. |
| **Payroll Run** | A batch calculation of employee earnings, deductions, advances, and net pay for a period (`Draft` → `Calculated` → `Reviewed` → `Approved` → `Locked` → `Paid` → `Posted`). |
| **Piece-Rate / Harvest Work** | Wage calculation based on approved quantity or weight (e.g., kg of tea/cardamom plucked) multiplied by an operation rate. |
| **PostingService** | The single, exclusive service permitted to write immutable rows to `journal_entries`/`journal_lines` and `stock_ledger_entries`. |
| **Reversal** | A new offsetting accounting or stock entry that negates a previously posted entry without modifying or deleting history. |
| **RLS (Row-Level Security)** | PostgreSQL database-enforced isolation ensuring queries only see rows matching `app.tenant_id`. |
| **Stock Ledger Entry** | An immutable record of inventory movement (inward/outward) that reconciles 1:1 with `stock_balances`. |
| **Tenant** | An isolated customer organization on the platform, owning one or more Companies. |
| **Three-Way Match** | Verification that Purchase Order quantity/price, Goods Receipt quantity, and Vendor Invoice quantity/price match within configured tolerances. |
| **Walking Skeleton** | A thin end-to-end vertical slice (Purchase Order) proving all architectural layers (UI → API → Policy → Workflow → Posting → Audit → DB RLS → Tests). |
