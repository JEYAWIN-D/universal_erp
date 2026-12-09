-- Phase 3 RLS for exchange_rates and uom_conversions
DO $$
DECLARE
  tbl text;
  phase3_tables text[] := ARRAY['exchange_rates', 'uom_conversions'];
BEGIN
  FOREACH tbl IN ARRAY phase3_tables LOOP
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

GRANT SELECT, INSERT, UPDATE, DELETE ON app.exchange_rates, app.uom_conversions TO app_runtime;
