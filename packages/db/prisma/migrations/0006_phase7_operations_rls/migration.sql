-- Phase 7 RLS for Production, QC, Packing, and Dispatch
DO $$
DECLARE
  tbl text;
  phase7_tables text[] := ARRAY[
    'bom_versions', 'bom_lines', 'production_orders',
    'qc_inspections', 'packing_containers', 'dispatch_shipments'
  ];
BEGIN
  FOREACH tbl IN ARRAY phase7_tables LOOP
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

GRANT SELECT, INSERT, UPDATE, DELETE ON app.bom_versions, app.bom_lines, app.production_orders, app.qc_inspections, app.packing_containers, app.dispatch_shipments TO app_runtime;
