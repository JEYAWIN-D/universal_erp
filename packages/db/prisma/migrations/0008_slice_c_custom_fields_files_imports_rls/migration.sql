-- Slice C RLS for Custom Fields, File Objects, and Import Batches
DO $$
DECLARE
  tbl text;
  slice_c_tables text[] := ARRAY[
    'custom_field_definitions', 'custom_field_values', 'file_objects', 'import_batches'
  ];
BEGIN
  FOREACH tbl IN ARRAY slice_c_tables LOOP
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

GRANT SELECT, INSERT, UPDATE, DELETE ON app.custom_field_definitions, app.custom_field_values, app.file_objects, app.import_batches TO app_runtime;
