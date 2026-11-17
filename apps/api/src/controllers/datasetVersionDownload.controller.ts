import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";

import { getCleanedDatasetVersionFile } from "../services/cleanedDatasetVersion.service.ts";

export async function downloadDatasetVersionHandler(
  req: AuthenticatedRequest,
  res: Response,
) {
  const organizationId = String(req.params.organizationId ?? "");
  const datasetId = String(req.params.datasetId ?? "");
  const versionId = String(req.params.versionId ?? "");

  try {
    const version = await getCleanedDatasetVersionFile(
      organizationId,
      datasetId,
      versionId,
    );

    return res.download(version.filePath, version.filename, (error) => {
      if (error) {
        console.error("Dataset version download error:", error);

        if (!res.headersSent) {
          res.status(500).json({
            success: false,
            message: "Unable to download dataset version.",
          });
        }
      }
    });
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message === "DATASET_VERSION_NOT_FOUND" ||
        error.message === "VERSION_FILE_NOT_FOUND"
      ) {
        return res.status(404).json({
          success: false,
          message: "Dataset version not found.",
        });
      }
    }

    console.error("Download dataset version error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to download dataset version.",
    });
  }
}
