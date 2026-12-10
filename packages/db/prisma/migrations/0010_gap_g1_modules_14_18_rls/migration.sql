-- Gap Phase G1 RLS for Modules 14-18
DO $$
DECLARE
  tbl text;
  g1_tables text[] := ARRAY[
    'leave_types', 'leave_balances', 'leave_applications', 'performance_reviews',
    'expense_claims', 'projects', 'project_tasks',
    'maintenance_work_orders', 'document_records'
  ];
BEGIN
  FOREACH tbl IN ARRAY g1_tables LOOP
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
  app.leave_types, app.leave_balances, app.leave_applications, app.performance_reviews,
  app.expense_claims, app.projects, app.project_tasks,
  app.maintenance_work_orders, app.document_records
TO app_runtime;
