-- Complete Master Prompt Modules RLS
DO $$
DECLARE
  tbl text;
  new_tables text[] := ARRAY[
    'departments', 'designations', 'cost_centres',
    'purchase_requisitions', 'requests_for_quotation', 'vendor_quotations', 'vendor_payments',
    'crm_leads', 'sales_quotations',
    'bank_statement_lines', 'fixed_assets', 'budgets', 'in_app_notifications'
  ];
BEGIN
  FOREACH tbl IN ARRAY new_tables LOOP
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

GRANT SELECT, INSERT, UPDATE, DELETE ON
  app.departments, app.designations, app.cost_centres,
  app.purchase_requisitions, app.requests_for_quotation, app.vendor_quotations, app.vendor_payments,
  app.crm_leads, app.sales_quotations,
  app.bank_statement_lines, app.fixed_assets, app.budgets, app.in_app_notifications
TO app_runtime;
