import { Router } from "express";
import {
  createConnection,
  executeQuery,
  listConnections,
  listHistory,
  testConnectionHandler,
} from "../controllers/sqlAnalytics.controller.ts";
import { authenticateToken } from "../middleware/auth.middleware.ts";
import { requireOrganizationMembership } from "../middleware/organization.middleware.ts";
import { requireOrganizationRole } from "../middleware/rbac.middleware.ts";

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

export default router;
