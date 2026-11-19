import type { Request, Response } from "express";
import { z } from "zod";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";
import {
  createBiDashboard,
  deleteBiDashboard,
  duplicateBiDashboard,
  getBiDashboard,
  listBiDashboards,
  listBiDashboardVersions,
  updateBiDashboard,
} from "../services/biDashboard.service.ts";

const uuid = z.string().uuid();
const configSchema = z.record(z.string(), z.any()).optional().default({});

function identity(req: Request, res: Response) {
  const userId = (req as AuthenticatedRequest).user?.id;
  const organizationId = req.params.organizationId;
  if (!userId) {
    res
      .status(401)
      .json({ success: false, message: "Authentication required." });
    return null;
  }
  if (
    typeof organizationId !== "string" ||
    !uuid.safeParse(organizationId).success
  ) {
    res
      .status(400)
      .json({ success: false, message: "Invalid organization ID." });
    return null;
  }
  return { userId, organizationId };
}

export async function listBiDashboardHandler(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;
  const limit = z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .safeParse(req.query.limit ?? 20);
  const offset = z.coerce
    .number()
    .int()
    .min(0)
    .safeParse(req.query.offset ?? 0);
  if (!limit.success || !offset.success) {
    res.status(400).json({ success: false, message: "Invalid pagination." });
    return;
  }
  try {
    const data = await listBiDashboards(
      i.organizationId,
      limit.data,
      offset.data,
    );
    res.json({
      success: true,
      data,
      pagination: {
        limit: limit.data,
        offset: offset.data,
        count: data.length,
      },
    });
  } catch (e) {
    console.error(e);
    res
      .status(500)
      .json({ success: false, message: "Unable to list dashboards." });
  }
}

export async function getBiDashboardHandler(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;
  if (!uuid.safeParse(req.params.dashboardId).success) {
    res.status(400).json({ success: false, message: "Invalid dashboard ID." });
    return;
  }
  const dashboard = await getBiDashboard(
    i.organizationId,
    String(req.params.dashboardId),
  );
  if (!dashboard) {
    res.status(404).json({ success: false, message: "Dashboard not found." });
    return;
  }
  res.json({ success: true, data: dashboard });
}

export async function createBiDashboardHandler(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;
  const schema = z.object({
    name: z.string().trim().min(1).max(255),
    description: z.string().max(5000).optional(),
    datasetId: uuid.nullable().optional(),
    config: configSchema,
    status: z.enum(["draft", "published", "archived"]).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        message: "Invalid dashboard payload.",
        errors: parsed.error.flatten(),
      });
    return;
  }
  try {
    const dashboard = await createBiDashboard({
      organizationId: i.organizationId,
      userId: i.userId,
      name: parsed.data.name,
      description: parsed.data.description,
      datasetId: parsed.data.datasetId,
      config: parsed.data.config,
      status: parsed.data.status,
    });
    res.status(201).json({ success: true, data: dashboard });
  } catch (e) {
    console.error(e);
    res
      .status(500)
      .json({ success: false, message: "Unable to create dashboard." });
  }
}

export async function updateBiDashboardHandler(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;
  if (!uuid.safeParse(req.params.dashboardId).success) {
    res.status(400).json({ success: false, message: "Invalid dashboard ID." });
    return;
  }
  const schema = z.object({
    name: z.string().trim().min(1).max(255).optional(),
    description: z.string().max(5000).nullable().optional(),
    datasetId: uuid.nullable().optional(),
    config: z.record(z.string(), z.any()).optional(),
    status: z.enum(["draft", "published", "archived"]).optional(),
    isShared: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        message: "Invalid dashboard payload.",
        errors: parsed.error.flatten(),
      });
    return;
  }
  try {
    const dashboard = await updateBiDashboard({
      organizationId: i.organizationId,
      dashboardId: String(req.params.dashboardId),
      userId: i.userId,
      ...parsed.data,
    });
    res.json({ success: true, data: dashboard });
  } catch (e) {
    if (e instanceof Error && e.message === "DASHBOARD_NOT_FOUND") {
      res.status(404).json({ success: false, message: "Dashboard not found." });
      return;
    }
    console.error(e);
    res
      .status(500)
      .json({ success: false, message: "Unable to update dashboard." });
  }
}

export async function duplicateBiDashboardHandler(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;
  try {
    const dashboard = await duplicateBiDashboard(
      i.organizationId,
      String(req.params.dashboardId),
      i.userId,
    );
    res.status(201).json({ success: true, data: dashboard });
  } catch (e) {
    if (e instanceof Error && e.message === "DASHBOARD_NOT_FOUND") {
      res.status(404).json({ success: false, message: "Dashboard not found." });
      return;
    }
    res
      .status(500)
      .json({ success: false, message: "Unable to duplicate dashboard." });
  }
}

export async function deleteBiDashboardHandler(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;
  try {
    await deleteBiDashboard(
      i.organizationId,
      String(req.params.dashboardId),
      i.userId,
    );
    res.status(204).send();
  } catch (e) {
    if (e instanceof Error && e.message === "DASHBOARD_NOT_FOUND") {
      res.status(404).json({ success: false, message: "Dashboard not found." });
      return;
    }
    res
      .status(500)
      .json({ success: false, message: "Unable to delete dashboard." });
  }
}

export async function listBiDashboardVersionsHandler(
  req: Request,
  res: Response,
) {
  const i = identity(req, res);
  if (!i) return;
  const data = await listBiDashboardVersions(
    i.organizationId,
    String(req.params.dashboardId),
  );
  res.json({ success: true, data });
}
