-- Phase 5 RLS for TaxEngine, Sales Orders, Invoices, Credit Notes, Customer Receipts
DO $$
DECLARE
  tbl text;
  phase5_tables text[] := ARRAY[
    'tax_codes', 'tax_rules', 'sales_orders', 'sales_order_lines',
    'sales_invoices', 'credit_notes', 'customer_receipts'
  ];
BEGIN
  FOREACH tbl IN ARRAY phase5_tables LOOP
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

GRANT SELECT, INSERT, UPDATE, DELETE ON app.tax_codes, app.tax_rules, app.sales_orders, app.sales_order_lines, app.sales_invoices, app.credit_notes, app.customer_receipts TO app_runtime;
