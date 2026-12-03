-- New "sales.today" permission (today's sales card). Only the protected OWNER
-- role gets it here because the owner cannot edit that role; every other role
-- is assigned from the roles page.
INSERT INTO "Permission"("key") VALUES ('sales.today') ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission"("roleId","permissionKey")
  SELECT "id",'sales.today' FROM "Role" WHERE "name"='OWNER' ON CONFLICT DO NOTHING;
