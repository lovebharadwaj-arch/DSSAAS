import { Router } from "express";
import {
  createConnection,
  deleteConnection,
  executeQuery,
  listConnections,
  listHistory,
  testConnectionHandler,
} from "../controllers/sqlAnalytics.controller.ts";
import { authenticateToken } from "../middleware/auth.middleware.ts";
import { requireOrganizationMembership } from "../middleware/organization.middleware.ts";
import { requireOrganizationRole } from "../middleware/rbac.middleware.ts";

import {
  aggregateSqlTable,
  getSqlSchemas,
  getSqlTableDetails,
  getSqlTableProfile,
  getSqlTables,
} from "../controllers/sqlAnalytics.controller.ts";

const router = Router({ mergeParams: true });
router.use(authenticateToken, requireOrganizationMembership);

router.get("/connections", listConnections);
router.post(
  "/connections",
  requireOrganizationRole("owner", "admin", "analyst"),
  createConnection,
);
router.post(
  "/connections/:connectionId/test",
  requireOrganizationRole("owner", "admin", "analyst"),
  testConnectionHandler,
);
router.post(
  "/connections/:connectionId/execute",
  requireOrganizationRole("owner", "admin", "analyst", "viewer"),
  executeQuery,
);
router.get("/history", listHistory);

router.get("/connections/:connectionId/schemas", getSqlSchemas);

router.get("/connections/:connectionId/tables", getSqlTables);

router.get("/connections/:connectionId/tables/:tableName", getSqlTableDetails);

router.get(
  "/connections/:connectionId/tables/:tableName/profile",
  getSqlTableProfile,
);

router.post(
  "/connections/:connectionId/aggregate",
  requireOrganizationRole("owner", "admin", "analyst"),
  aggregateSqlTable,
);

router.delete(
  "/connections/:connectionId",
  requireOrganizationRole("owner", "admin"),
  deleteConnection,
);

export default router;
