import type { Response } from "express";
import { z } from "zod";

import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";
import { listCleanedDatasetVersions } from "../services/cleanedDatasetVersion.service.ts";

const uuidSchema = z.string().uuid();

export async function listDatasetVersionsHandler(
  req: AuthenticatedRequest,
  res: Response,
) {
  const organizationId = String(req.params.organizationId ?? "");
  const datasetId = String(req.params.datasetId ?? "");

  if (
    !uuidSchema.safeParse(organizationId).success ||
    !uuidSchema.safeParse(datasetId).success
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid organization ID or dataset ID.",
    });
  }

  try {
    const versions = await listCleanedDatasetVersions(
      organizationId,
      datasetId,
    );

    return res.status(200).json({
      success: true,
      data: versions,
    });
  } catch (error) {
    console.error("List dataset versions error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch dataset versions.",
    });
  }
}
