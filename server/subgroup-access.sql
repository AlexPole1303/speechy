ALTER TABLE class_subgroups ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_subgroup_members ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
 IF EXISTS(select 1 from pg_roles where rolname='speechy_web_app') THEN
 GRANT SELECT,INSERT,UPDATE,DELETE ON class_subgroups,class_subgroup_members TO speechy_web_app;
 IF NOT EXISTS(select 1 from pg_policies where schemaname='speechy_web' and tablename='class_subgroups' and policyname='server_subgroups') THEN CREATE POLICY server_subgroups ON class_subgroups TO speechy_web_app USING(true) WITH CHECK(true); END IF;
 IF NOT EXISTS(select 1 from pg_policies where schemaname='speechy_web' and tablename='class_subgroup_members' and policyname='server_members') THEN CREATE POLICY server_members ON class_subgroup_members TO speechy_web_app USING(true) WITH CHECK(true); END IF;
 END IF;
END $$;
