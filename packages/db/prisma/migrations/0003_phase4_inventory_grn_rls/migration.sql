-- Phase 4 RLS and Stock Ledger Immutability (D-8, D-10)
DO $$
DECLARE
  tbl text;
  phase4_tables text[] := ARRAY[
    'warehouses', 'stock_balances', 'stock_ledger_entries',
    'goods_receipts', 'goods_receipt_lines', 'vendor_invoices'
  ];
BEGIN
  FOREACH tbl IN ARRAY phase4_tables LOOP
    EXECUTE format('ALTER TABLE app.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE app.%I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON app.%I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON app.%I USING (tenant_id = app.current_tenant_id()) WITH CHECK (tenant_id = app.current_tenant_id());',
      tbl
    );
  END LOOP;
END
$$;

DROP TRIGGER IF EXISTS trg_stock_ledger_immutable ON app.stock_ledger_entries;
CREATE TRIGGER trg_stock_ledger_immutable
  BEFORE UPDATE OR DELETE ON app.stock_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION audit.prevent_mutation();

GRANT SELECT, INSERT, UPDATE, DELETE ON app.warehouses, app.stock_balances, app.goods_receipts, app.goods_receipt_lines, app.vendor_invoices TO app_runtime;
GRANT SELECT, INSERT ON app.stock_ledger_entries TO app_runtime;
