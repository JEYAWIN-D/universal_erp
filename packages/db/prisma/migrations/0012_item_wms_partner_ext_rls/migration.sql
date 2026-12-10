-- Item 1: WarehouseBin RLS Policy

ALTER TABLE app.warehouse_bins ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.warehouse_bins FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON app.warehouse_bins;
CREATE POLICY tenant_isolation ON app.warehouse_bins
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
