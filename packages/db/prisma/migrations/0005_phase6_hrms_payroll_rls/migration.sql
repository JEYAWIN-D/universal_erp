-- Phase 6 RLS for HRMS, Attendance, Piece-Rate, Advances, and Payroll Runs
DO $$
DECLARE
  tbl text;
  phase6_tables text[] := ARRAY[
    'employee_categories', 'pay_schemes', 'employees', 'attendance_logs',
    'piece_rate_records', 'employee_advances', 'payroll_runs', 'payroll_items'
  ];
BEGIN
  FOREACH tbl IN ARRAY phase6_tables LOOP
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

GRANT SELECT, INSERT, UPDATE, DELETE ON app.employee_categories, app.pay_schemes, app.employees, app.attendance_logs, app.piece_rate_records, app.employee_advances, app.payroll_runs, app.payroll_items TO app_runtime;
