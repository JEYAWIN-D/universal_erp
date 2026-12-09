# Database Relationship Design (`database-design.md`)

## 1. PostgreSQL Schemas & Roles

| Schema | Purpose | Primary DB Role | RLS |
| :--- | :--- | :--- | :--- |
| `platform` | Tenants, plans, subscriptions, config versions, role templates, break-glass grants, platform audit | `platform_runtime` | N/A (platform-scoped) |
| `app` | All tenant-owned operational & master data | `app_runtime` (no `BYPASSRLS`, not table owner) | **ENABLE + FORCE RLS** |
| `audit` | Append-only hash-chained `audit_event`, restricted-read logs, `document_link` | `app_runtime` (INSERT/SELECT only; no UPDATE/DELETE) | **ENABLE + FORCE RLS** |
| `reporting` | Materialized views & curated read-only views for reports and R2 report builder | `app_runtime` | Views enforce `tenant_id = current_setting('app.tenant_id', true)::uuid` |

---

## 2. Universal Table Standards (Part 4)

- **Primary Keys:** `id UUID` (UUID v7 generated in app).
- **Tenant Column:** Every table in `app` and `audit` has `tenant_id UUID NOT NULL`.
- **Composite Foreign Keys:** Parent tables expose `UNIQUE (tenant_id, id)`. Child tables reference `FOREIGN KEY (tenant_id, parent_id) REFERENCES parent(tenant_id, id)`.
- **Standard Audit Columns:** `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `created_by UUID NOT NULL`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_by UUID NOT NULL`, `version INT NOT NULL DEFAULT 1`.
- **Money & Quantity Precision (D-7):**
  - Money: `NUMERIC(19, 4)` + `currency_code CHAR(3) NOT NULL`
  - Quantity: `NUMERIC(18, 6)`
  - Rates / FX: `NUMERIC(18, 8)`
- **RLS Policy Pattern (applied via reviewed SQL migration):**
  ```sql
  ALTER TABLE app.<table_name> ENABLE ROW LEVEL SECURITY;
  ALTER TABLE app.<table_name> FORCE ROW LEVEL SECURITY;
  CREATE POLICY tenant_isolation ON app.<table_name>
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
  ```

---

## 3. Core Entity Relationship Diagram (R1 Foundation + Walking Skeleton)

```mermaid
erDiagram
    TENANT ||--o{ CONFIG_VERSION : publishes
    TENANT ||--o{ SUBSCRIPTION : has
    TENANT ||--o{ BREAK_GLASS_GRANT : logs

    COMPANY ||--o{ BRANCH : has
    COMPANY ||--o{ FISCAL_YEAR : defines
    FISCAL_YEAR ||--o{ ACCOUNTING_PERIOD : contains
    COMPANY ||--o{ NUMBER_SERIES : configures

    USER ||--o{ USER_ROLE : assigned
    ROLE ||--o{ ROLE_PERMISSION : grants
    USER ||--o{ DEVICE_SESSION : authenticates

    PURCHASE_ORDER ||--|{ PURCHASE_ORDER_LINE : contains
    PURCHASE_ORDER }o--|| PARTY : vendor
    PURCHASE_ORDER }o--|| CONFIG_VERSION : created_under
    PURCHASE_ORDER ||--o{ APPROVAL_INSTANCE : routes_through
    PURCHASE_ORDER ||--o{ DOCUMENT_LINK : links_to

    GOODS_RECEIPT ||--|{ GOODS_RECEIPT_LINE : contains
    GOODS_RECEIPT }o--|| PURCHASE_ORDER : receives
    GOODS_RECEIPT ||--o{ STOCK_LEDGER_ENTRY : posts_to

    STOCK_LEDGER_ENTRY }o--|| ITEM : tracks
    STOCK_BALANCE }o--|| ITEM : summarizes

    JOURNAL_ENTRY ||--|{ JOURNAL_LINE : balances
    JOURNAL_LINE }o--|| ACCOUNT : posts_to
    JOURNAL_ENTRY }o--|| ACCOUNTING_PERIOD : belongs_to
```

---

## 4. Key Tables by Schema

### `platform` Schema
- `tenants` (`id`, `slug`, `name`, `status`, `primary_country`, `default_currency`, `timezone`, `kms_key_id`, `db_routing_key`)
- `plans` (`id`, `code`, `name`, `limits_json`)
- `subscriptions` (`id`, `tenant_id`, `plan_id`, `status`, `starts_at`, `ends_at`)
- `usage_meters` (`id`, `tenant_id`, `metric_key`, `period_month`, `value`)
- `config_versions` (`id`, `tenant_id`, `version_no`, `status` [`DRAFT` | `PUBLISHED` | `SUPERSEDED`], `effective_from`, `payload_json`, `published_at`, `published_by`)
- `break_glass_grants` (`id`, `tenant_id`, `platform_user_id`, `reason`, `ticket_id`, `expires_at`, `allow_restricted_fields`, `revoked_at`)

### `app` Schema (Core & R1)
- **IAM:** `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `device_sessions`, `delegations`
- **Org & Master:** `companies`, `branches`, `departments`, `warehouses`, `uoms`, `uom_conversions`, `currencies`, `exchange_rates`, `items`, `parties`, `accounts` (COA)
- **Config & Custom Fields:** `number_series` (locked via `FOR UPDATE`), `custom_field_definitions`, `custom_field_values` (`value_text`, `value_number`, `value_date`, `value_bool`, `value_ref`)
- **Workflow & Infra:** `approval_instances`, `approval_steps`, `outbox_events`, `idempotency_keys`, `import_batches`, `data_export_jobs`, `files`
- **Finance:** `fiscal_years`, `accounting_periods` (`OPEN` | `LOCKED` | `CLOSED`), `posting_profiles`, `journal_entries`, `journal_lines` (monthly range-partitioned; `UPDATE`/`DELETE` revoked + trigger)
- **Procurement:** `purchase_requisitions`, `rfqs`, `vendor_quotations`, `purchase_orders`, `purchase_order_lines`, `goods_receipts`, `goods_receipt_lines`, `vendor_invoices`, `vendor_payments`
- **Inventory:** `stock_balances` (`tenant_id, warehouse_id, item_id, batch_id, stock_status` with `CHECK (qty >= 0)` when negative stock disabled), `stock_ledger_entries` (immutable, monthly partitioned)
- **Sales:** `sales_quotations`, `sales_orders`, `sales_order_lines`, `deliveries`, `sales_invoices`, `credit_notes`, `customer_receipts`, `tax_codes`, `tax_rules`
- **HRMS & Payroll:** `employee_categories`, `pay_schemes`, `employees` (restricted fields KMS-encrypted), `attendance_logs`, `piece_rate_records`, `payroll_runs` (`UNIQUE (tenant_id, period_id, run_type)`), `payroll_items`, `employee_advances`, `loan_schedules`

### `audit` Schema
- `audit_events` (`id`, `tenant_id`, `actor_id`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `reason`, `ip_address`, `device_id`, `correlation_id`, `prev_hash`, `row_hash`, `created_at`) — monthly partitioned; `UPDATE`/`DELETE` revoked + trigger.
- `restricted_read_logs` (`id`, `tenant_id`, `actor_id`, `entity_type`, `entity_id`, `fields_accessed`, `reason`, `created_at`).
- `document_links` (`id`, `tenant_id`, `source_type`, `source_id`, `target_type`, `target_id`, `link_type`).

---

## 5. Record Lifecycle Matrix (Part 4)

| Document State | Edit | Submit | Approve / Reject | Post | Cancel | Reverse | Delete |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `DRAFT` | Yes | Yes | No | No | Yes (soft) | No | Yes (soft, if unnumbered) |
| `SUBMITTED` / `UNDER_REVIEW` | No | No | Yes | No | Yes | No | No |
| `APPROVED` | No | No | No | Yes | Yes (if unposted) | No | No |
| `POSTED` | No | No | No | No | No | **Yes (creates reversal)** | No |
| `CANCELLED` | No | No | No | No | No | No | No |
| `REVERSED` | No | No | No | No | No | No | No |

## 6. Database-Level Integrity Triggers (Hand-Written SQL)
1. **Ledger Immutability:** `BEFORE UPDATE OR DELETE` trigger on `app.journal_entries`, `app.journal_lines`, `app.stock_ledger_entries`, and `audit.audit_events` raising an exception.
2. **Double-Entry Balance:** `CONSTRAINT TRIGGER ... DEFERRABLE INITIALLY DEFERRED` on `app.journal_lines` verifying `SUM(debit_base) = SUM(credit_base)` per `(tenant_id, journal_entry_id)` at commit.
3. **Closed Period Guard:** Trigger on `app.journal_entries` rejecting inserts into `LOCKED` or `CLOSED` `accounting_periods`.
4. **Amount & Quantity Checks:** `CHECK (quantity > 0)`, `CHECK (unit_price >= 0)`, `CHECK (debit >= 0 AND credit >= 0 AND NOT (debit > 0 AND credit > 0))`.
