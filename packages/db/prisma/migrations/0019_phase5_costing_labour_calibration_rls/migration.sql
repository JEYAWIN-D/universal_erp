-- Phase 5: ProductionLabourLog RLS Policies

DO $$
BEGIN
  ALTER TABLE app.production_labour_logs ENABLE ROW LEVEL SECURITY;
  ALTER TABLE app.production_labour_logs FORCE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON app.production_labour_logs;
  CREATE POLICY tenant_isolation ON app.production_labour_logs
    USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
    WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
END $$;
