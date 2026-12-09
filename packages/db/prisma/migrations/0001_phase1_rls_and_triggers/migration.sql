-- Hand-written SQL migration for PostgreSQL RLS, immutability, double-entry balance, and period locks.
-- Applied after Prisma table creation.

-- 1. Helper function to read current tenant_id safely
CREATE OR REPLACE FUNCTION app.current_tenant_id() RETURNS uuid AS $$
BEGIN
  RETURN NULLIF(current_setting('app.tenant_id', true), '')::uuid;
END;
$$ LANGUAGE plpgsql STABLE;

-- 2. Enable + FORCE RLS on all tenant-owned tables in app and audit schemas
DO $$
DECLARE
  tbl text;
  app_tables text[] := ARRAY[
    'companies', 'branches', 'users', 'roles', 'role_permissions', 'user_roles',
    'device_sessions', 'number_series', 'fiscal_years', 'accounting_periods',
    'accounts', 'parties', 'items', 'purchase_orders', 'purchase_order_lines',
    'journal_entries', 'journal_lines', 'approval_instances', 'approval_steps',
    'outbox_events', 'idempotency_keys'
  ];
  audit_tables text[] := ARRAY[
    'audit_events', 'restricted_read_logs', 'document_links'
  ];
BEGIN
  FOREACH tbl IN ARRAY app_tables LOOP
    EXECUTE format('ALTER TABLE app.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE app.%I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON app.%I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON app.%I USING (tenant_id = app.current_tenant_id()) WITH CHECK (tenant_id = app.current_tenant_id());',
      tbl
    );
  END LOOP;

  FOREACH tbl IN ARRAY audit_tables LOOP
    EXECUTE format('ALTER TABLE audit.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE audit.%I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON audit.%I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON audit.%I USING (tenant_id = app.current_tenant_id()) WITH CHECK (tenant_id = app.current_tenant_id());',
      tbl
    );
  END LOOP;
END
$$;

-- 3. Immutability trigger for ledgers and audit_events (D-8, Part 9)
CREATE OR REPLACE FUNCTION audit.prevent_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Immutable table %.%: % operations are forbidden', TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_journal_entries_immutable ON app.journal_entries;
CREATE TRIGGER trg_journal_entries_immutable
  BEFORE UPDATE OR DELETE ON app.journal_entries
  FOR EACH ROW EXECUTE FUNCTION audit.prevent_mutation();

DROP TRIGGER IF EXISTS trg_journal_lines_immutable ON app.journal_lines;
CREATE TRIGGER trg_journal_lines_immutable
  BEFORE UPDATE OR DELETE ON app.journal_lines
  FOR EACH ROW EXECUTE FUNCTION audit.prevent_mutation();

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit.audit_events;
CREATE TRIGGER trg_audit_events_immutable
  BEFORE UPDATE OR DELETE ON audit.audit_events
  FOR EACH ROW EXECUTE FUNCTION audit.prevent_mutation();

-- 4. Deferred constraint trigger enforcing Debit == Credit on journal_lines (D-8)
CREATE OR REPLACE FUNCTION app.check_journal_balanced() RETURNS trigger AS $$
DECLARE
  v_diff numeric(19,4);
BEGIN
  SELECT COALESCE(SUM(debit_base) - SUM(credit_base), 0)
    INTO v_diff
    FROM app.journal_lines
   WHERE tenant_id = NEW.tenant_id
     AND journal_entry_id = NEW.journal_entry_id;

  IF v_diff <> 0 THEN
    RAISE EXCEPTION 'Unbalanced journal entry % (diff = %)', NEW.journal_entry_id, v_diff;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_journal_balanced ON app.journal_lines;
CREATE CONSTRAINT TRIGGER trg_journal_balanced
  AFTER INSERT ON app.journal_lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION app.check_journal_balanced();

-- 5. Closed/Locked accounting period guard (D-8)
CREATE OR REPLACE FUNCTION app.check_period_open() RETURNS trigger AS $$
DECLARE
  v_status app."PeriodStatus";
BEGIN
  SELECT status INTO v_status
    FROM app.accounting_periods
   WHERE tenant_id = NEW.tenant_id
     AND id = NEW.period_id;

  IF v_status IS NULL OR v_status <> 'OPEN' THEN
    RAISE EXCEPTION 'Cannot post to accounting period % with status %', NEW.period_id, COALESCE(v_status::text, 'MISSING');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_journal_period_open ON app.journal_entries;
CREATE TRIGGER trg_journal_period_open
  BEFORE INSERT ON app.journal_entries
  FOR EACH ROW EXECUTE FUNCTION app.check_period_open();

-- 6. CHECK constraints for quantities, prices, and debit/credit rules
ALTER TABLE app.purchase_order_lines
  DROP CONSTRAINT IF EXISTS chk_po_line_positive_qty,
  ADD CONSTRAINT chk_po_line_positive_qty CHECK (quantity > 0),
  DROP CONSTRAINT IF EXISTS chk_po_line_nonneg_price,
  ADD CONSTRAINT chk_po_line_nonneg_price CHECK (unit_price >= 0 AND line_total >= 0);

ALTER TABLE app.journal_lines
  DROP CONSTRAINT IF EXISTS chk_journal_line_amounts,
  ADD CONSTRAINT chk_journal_line_amounts CHECK (
    debit >= 0 AND credit >= 0 AND debit_base >= 0 AND credit_base >= 0
    AND NOT (debit_base > 0 AND credit_base > 0)
    AND (debit_base > 0 OR credit_base > 0)
  );

-- 7. Role Grants (app_runtime cannot UPDATE/DELETE ledgers or audit_events)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO app_runtime;
REVOKE UPDATE, DELETE ON app.journal_entries, app.journal_lines FROM app_runtime;
GRANT SELECT, INSERT ON audit.audit_events, audit.restricted_read_logs, audit.document_links TO app_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform TO platform_runtime;
