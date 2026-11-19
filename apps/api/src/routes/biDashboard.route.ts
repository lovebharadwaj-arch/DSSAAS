import { Router } from "express";
import {
  createBiDashboardHandler,
  deleteBiDashboardHandler,
  duplicateBiDashboardHandler,
  getBiDashboardHandler,
  listBiDashboardHandler,
  listBiDashboardVersionsHandler,
  updateBiDashboardHandler,
} from "../controllers/biDashboard.controller.ts";
import { authenticateToken } from "../middleware/auth.middleware.ts";
import { requireOrganizationMembership } from "../middleware/organization.middleware.ts";

const router = Router({ mergeParams: true });
router.use(authenticateToken, requireOrganizationMembership);
router.get("/", listBiDashboardHandler);
router.post("/", createBiDashboardHandler);
router.post("/:dashboardId/duplicate", duplicateBiDashboardHandler);
router.get("/:dashboardId", getBiDashboardHandler);
router.patch("/:dashboardId", updateBiDashboardHandler);
router.delete("/:dashboardId", deleteBiDashboardHandler);
router.get("/:dashboardId/versions", listBiDashboardVersionsHandler);
export default router;
