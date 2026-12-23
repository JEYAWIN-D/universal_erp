-- Phase 1: StockReservation RLS Policies

DO $$
BEGIN
  ALTER TABLE app.stock_reservations ENABLE ROW LEVEL SECURITY;
  ALTER TABLE app.stock_reservations FORCE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation ON app.stock_reservations;
  CREATE POLICY tenant_isolation ON app.stock_reservations
    USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
    WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
END $$;
