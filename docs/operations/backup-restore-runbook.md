# Backup, Restore & Tenant Offboarding Runbook (`backup-restore-runbook.md`)

**Targets (Part 11):** RPO `15 minutes` | RTO `4 hours` | Availability `99.9%`

## 1. Automated Backup Strategy
1. **Continuous WAL Archiving (PITR):** PostgreSQL 16+ WAL segments archived every 5 minutes (or on segment switch) to encrypted object storage.
2. **Daily Logical & Physical Snapshots:** `pg_basebackup` + `pg_dump --format=custom` nightly at `01:00 UTC`.
3. **Redis & Object Storage:** Redis AOF persistence enabled; S3-compatible bucket versioning + cross-region replication.

## 2. Pre-Deploy Migration Backup Procedure
Before running `pnpm db:migrate:deploy` in staging or production:
1. Trigger an on-demand snapshot: `pg_dump -Fc -d custom_erp -f pre_deploy_$(date -u +%Y%m%dT%H%M%SZ).dump`.
2. Verify `apps/api` and `apps/worker` readiness via `GET /ready`.
3. Apply migrations: `pnpm db:migrate:deploy`.

## 3. Quarterly Restore Drill Procedure
1. Provision a clean PostgreSQL 16+ instance.
2. Restore the latest base backup + replay WAL to target timestamp (`recovery_target_time`).
3. Verify:
   - `SELECT count(*) FROM platform.tenants;`
   - Run `pnpm test:isolation` against the restored database.
   - Verify `SUM(debit_base) = SUM(credit_base)` across `app.journal_lines`.
   - Verify `SUM(qty_delta) = SUM(qty_on_hand)` between `app.stock_ledger_entries` and `app.stock_balances`.

## 4. Tenant Offboarding & DPDP/GDPR Compliance (D-15, Part 11)
1. **Full Export:** Run `DataExportJob` for `tenant_id` (JSON/CSV + S3 attachments) and deliver expiring signed URL.
2. **Retention Hold:** Maintain read-only archive for the contracted/statutory retention period.
3. **Certified Deletion / Anonymization:** Where accounting laws require keeping financial ledger rows, anonymize PII (`users.email`, `users.full_name`, `employees.*` restricted fields) and destroy the tenant's KMS data encryption key (`kms_key_id`).
