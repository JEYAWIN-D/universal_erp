-- Phase 9 RLS for Auditor Workspace, SSO Configs, and Mobile Sync Tombstones
DO $$
DECLARE
  tbl text;
  phase9_tables text[] := ARRAY[
    'audit_engagements', 'audit_findings', 'sso_provider_configs', 'sync_tombstones'
  ];
BEGIN
  FOREACH tbl IN ARRAY phase9_tables LOOP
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

GRANT SELECT, INSERT, UPDATE, DELETE ON app.audit_engagements, app.audit_findings, app.sso_provider_configs, app.sync_tombstones TO app_runtime;
