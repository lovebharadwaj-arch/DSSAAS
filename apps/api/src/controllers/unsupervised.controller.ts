import type { Response } from "express";
import { parse } from "csv-parse";
import fs from "node:fs";
import path from "node:path";

import { pool } from "../config/postragesql.ts";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";

import {
  runPythonClustering,
  runPythonDimensionalityReduction,
  runPythonAnomalyDetection,
} from "../services/ML.Service.ts";

// =====================================================
// Dataset Loader
// =====================================================

async function loadDatasetRows(
  organizationId: string,
  datasetId: string,
) {
  const result = await pool.query(
    `
    SELECT id, organization_id, status, storage_key
    FROM public.datasets
    WHERE id = $1
      AND organization_id = $2
      AND status = 'ready'
    LIMIT 1
    `,
    [datasetId, organizationId],
  );

  if (result.rows.length === 0) {
    throw new Error("Dataset not found or not ready.");
  }

  const storageKey = result.rows[0].storage_key;

  if (
    typeof storageKey !== "string" ||
    !storageKey.startsWith("local/datasets/")
  ) {
    throw new Error("Invalid dataset storage location.");
  }

  const filename = path.basename(storageKey);

  const filePath = path.resolve(
    process.cwd(),
    "uploads",
    "datasets",
    filename,
  );

  if (!fs.existsSync(filePath)) {
    throw new Error("Dataset CSV file not found.");
  }

  const fileContent = fs.readFileSync(filePath, "utf8");

  const rows = await new Promise<Record<string, unknown>[]>(
    (resolve, reject) => {
      parse(
        fileContent,
        {
          columns: true,
          bom: true,
          skip_empty_lines: true,
          relax_column_count: false,
          max_record_size: 10 * 1024 * 1024,
        },
        (error, records) => {
          if (error) {
            reject(error);
            return;
          }

          resolve(records as Record<string, unknown>[]);
        },
      );
    },
  );

  if (rows.length === 0) {
    throw new Error("Dataset contains no records.");
  }

  return rows;
}

// =====================================================
// Shared Analysis Handler
// =====================================================

async function executeUnsupervisedAnalysis(
  req: AuthenticatedRequest,
  res: Response,
  operation: (
    rows: Record<string, unknown>[],
    input: Record<string, unknown>,
  ) => Promise<unknown>,
) {
  const organizationId = req.params.organizationId;
  const datasetId = req.params.datasetId;

  if (
    typeof organizationId !== "string" ||
    typeof datasetId !== "string"
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid organization or dataset ID.",
    });
    return;
  }

  try {
    const rows = await loadDatasetRows(
      organizationId,
      datasetId,
    );

    const result = await operation(
      rows,
      req.body ?? {},
    );

    res.status(200).json({
      success: true,
      dataset_id: datasetId,
      result,
    });
  } catch (error) {
    console.error("Unsupervised ML operation failed:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Unsupervised ML operation failed.";

    const isDatasetError =
      message.includes("Dataset") ||
      message.includes("dataset") ||
      message.includes("storage") ||
      message.includes("CSV");

    res.status(isDatasetError ? 400 : 502).json({
      success: false,
      message,
    });
  }
}

// =====================================================
// Clustering
// =====================================================

export async function runClusteringHandler(
  req: AuthenticatedRequest,
  res: Response,
) {
  return executeUnsupervisedAnalysis(
    req,
    res,
    (rows, input) =>
      runPythonClustering({
        rows,
        algorithm:
          typeof input.algorithm === "string"
            ? input.algorithm
            : "kmeans",
        n_clusters:
          typeof input.n_clusters === "number"
            ? input.n_clusters
            : 3,
      }),
  );
}

// =====================================================
// Dimensionality Reduction
// =====================================================

export async function runDimensionalityReductionHandler(
  req: AuthenticatedRequest,
  res: Response,
) {
  return executeUnsupervisedAnalysis(
    req,
    res,
    (rows, input) =>
      runPythonDimensionalityReduction({
        rows,
        algorithm:
          typeof input.algorithm === "string"
            ? input.algorithm
            : "pca",
        n_components:
          typeof input.n_components === "number"
            ? input.n_components
            : 2,
      }),
  );
}

// =====================================================
// Anomaly Detection
// =====================================================

export async function runAnomalyDetectionHandler(
  req: AuthenticatedRequest,
  res: Response,
) {
  return executeUnsupervisedAnalysis(
    req,
    res,
    (rows, input) =>
      runPythonAnomalyDetection({
        rows,
        algorithm:
          typeof input.algorithm === "string"
            ? input.algorithm
            : "isolation_forest",
        contamination:
          typeof input.contamination === "number"
            ? input.contamination
            : 0.05,
      }),
  );
}
