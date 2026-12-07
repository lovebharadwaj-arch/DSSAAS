import { Router } from "express";

import { authenticateToken } from "../middleware/auth.middleware.ts";
import { requireOrganizationMembership } from "../middleware/organization.middleware.ts";
import { uploadCsv } from "../middleware/upload.middleware.ts";
import { requireOrganizationRole } from "../middleware/rbac.middleware.ts";

import {
  deleteDatasetHandler,
  getDatasetHandler,
  listDatasetsHandler,
} from "../controllers/dataset.controller.ts";
import { uploadDatasetHandler } from "../controllers/datasetUpload.controller.ts";

import { profileDatasetHandler } from "../controllers/csvProfilling.controller.ts";

import { saveCleanedDatasetVersionHandler } from "../controllers/cleanedDatasetVersion.controller.ts";
import { columnDistributionHandler } from "../controllers/columnDistribution.controller.ts";
import { previewDataCleaningHandler } from "../controllers/dataCleaning.controller.ts";
import { previewDatasetHandler } from "../controllers/dataSetPreview.controller.ts";

import { listDatasetVersionsHandler } from "../controllers/datasetVersion.controller.ts";
import { downloadDatasetVersionHandler } from "../controllers/datasetVersionDownload.controller.ts";
import { trainDatasetModelHandler } from "../controllers/mlTraining.controller.ts";
import {
  runAnomalyDetectionHandler,
  runClusteringHandler,
  runDimensionalityReductionHandler,
} from "../controllers/unsupervised.controller.ts";

const router = Router({ mergeParams: true });

router.use(authenticateToken);
router.use(requireOrganizationMembership);

router.post("/:datasetId/profile", profileDatasetHandler);

// Upload a CSV dataset
router.post("/", requireOrganizationRole("owner", "admin", "analyst"), uploadCsv, uploadDatasetHandler);

// List datasets
router.get("/", listDatasetsHandler);

// Get one dataset
router.get("/:datasetId", getDatasetHandler);

// Soft-delete a dataset
router.delete("/:datasetId", requireOrganizationRole("owner", "admin", "analyst"), deleteDatasetHandler);

router.get("/:datasetId/preview", previewDatasetHandler);

router.post("/:datasetId/distribution", columnDistributionHandler);

router.post("/:datasetId/clean/preview", previewDataCleaningHandler);

router.post("/:datasetId/clean/save", requireOrganizationRole("owner", "admin", "analyst"), saveCleanedDatasetVersionHandler);

router.post("/:datasetId/train", requireOrganizationRole("owner", "admin", "analyst"), trainDatasetModelHandler);

// =====================================================
// Unsupervised Machine Learning
// =====================================================

router.post(
  "/:datasetId/clustering",
  authenticateToken,
  requireOrganizationMembership,
  requireOrganizationRole("owner", "admin", "analyst"),
  runClusteringHandler,
);

router.post(
  "/:datasetId/dimensionality-reduction",
  authenticateToken,
  requireOrganizationMembership,
  requireOrganizationRole("owner", "admin", "analyst"),
  runDimensionalityReductionHandler,
);

router.post(
  "/:datasetId/anomaly-detection",
  authenticateToken,
  requireOrganizationMembership,
  requireOrganizationRole("owner", "admin", "analyst"),
  runAnomalyDetectionHandler,
);

router.get("/:datasetId/versions", listDatasetVersionsHandler);

router.get(
  "/:datasetId/versions/:versionId/download",
  downloadDatasetVersionHandler,
);

export default router;
