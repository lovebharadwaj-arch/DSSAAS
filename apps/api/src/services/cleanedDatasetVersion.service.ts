import {
  cleanCsvWithPython,
  type PythonDataCleaningOptions,
} from "./dataCleaningPython.service.ts";

import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { pool } from "../config/postragesql.ts";

export interface SaveCleanedDatasetOptions extends PythonDataCleaningOptions {
  removeDuplicates: boolean;
  missingValues: "keep" | "drop_rows" | "fill_empty";
  trimWhitespace?: boolean;
  removeEmptyRows?: boolean;
  removeEmptyColumns?: boolean;
}

interface DatasetVersionRow {
  id: string;
  dataset_id: string;
  version_number: number;
  storage_key: string;
  file_size_bytes: number;
  schema_snapshot: {
    columns: string[];
    rowCount: number;
  };
  created_at: string;
}

export async function saveCleanedDatasetVersion(
  organizationId: string,
  datasetId: string,
  userId: string,
  options: SaveCleanedDatasetOptions,
) {
  // 1. Verify dataset ownership.
  const original = await pool.query<{ storage_key: string }>(
    `SELECT storage_key
     FROM public.datasets
     WHERE id = $1
       AND organization_id = $2
       AND status <> 'deleted'`,
    [datasetId, organizationId],
  );

  if (original.rows.length === 0) {
    throw new Error("DATASET_NOT_FOUND");
  }

  const originalStorageKey = original.rows[0].storage_key;

  if (!originalStorageKey) {
    throw new Error("DATASET_FILE_NOT_FOUND");
  }

  // 2. Resolve the original CSV file.
  const originalPath = path.join(
    process.cwd(),
    "uploads",
    "datasets",
    path.basename(originalStorageKey),
  );

  let csvBuffer: Buffer;

  try {
    csvBuffer = await fs.readFile(originalPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;

    if (code === "ENOENT" || code === "ENOTDIR") {
      throw new Error("DATASET_FILE_NOT_FOUND");
    }

    throw error;
  }

  // 3. Send the original CSV to Python.
  const pythonResult = await cleanCsvWithPython(
    csvBuffer,
    path.basename(originalStorageKey),
    {
      removeDuplicates: options.removeDuplicates,
      missingValues: options.missingValues,
      trimWhitespace: options.trimWhitespace ?? true,
      removeEmptyRows: options.removeEmptyRows ?? false,
      removeEmptyColumns: options.removeEmptyColumns ?? false,
      missingStrategies: options.missingStrategies ?? {},
      columnFilters: options.columnFilters ?? [],
    },
  );

  if (!pythonResult.success || !pythonResult.cleaned_csv) {
    throw new Error("PYTHON_CLEANING_FAILED");
  }

  // 4. Use Python's cleaned CSV and metadata.
  const cleanedCsv = pythonResult.cleaned_csv;
  const cleanedColumns = pythonResult.columns;
  const originalRowCount = pythonResult.original_rows;
  const cleanedRowCount = pythonResult.cleaned_rows;

  const fileName = `${randomUUID()}.csv`;
  const storageKey = `local/datasets/${fileName}`;

  const uploadDirectory = path.join(process.cwd(), "uploads", "datasets");

  const newFilePath = path.join(uploadDirectory, fileName);

  await fs.mkdir(uploadDirectory, { recursive: true });

  // Create a new file. Never overwrite the original.
  await fs.writeFile(newFilePath, cleanedCsv, {
    encoding: "utf8",
    flag: "wx",
  });

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    // 5. Lock the dataset row so concurrent saves serialize.
    const dataset = await client.query(
      `SELECT id
       FROM public.datasets
       WHERE id = $1
         AND organization_id = $2
         AND status <> 'deleted'
       FOR UPDATE`,
      [datasetId, organizationId],
    );

    if (dataset.rows.length === 0) {
      throw new Error("DATASET_NOT_FOUND");
    }

    // 6. Calculate the next version number.
    const versionResult = await client.query<{ next_version: number }>(
      `SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
       FROM public.dataset_versions
       WHERE dataset_id = $1`,
      [datasetId],
    );

    const versionNumber = Number(versionResult.rows[0].next_version);

    const fileSizeBytes = Buffer.byteLength(cleanedCsv, "utf8");

    // 7. Register the new cleaned dataset version.
    const inserted = await client.query<DatasetVersionRow>(
      `INSERT INTO public.dataset_versions (
         organization_id,
         dataset_id,
         version_number,
         storage_key,
         file_size_bytes,
         schema_snapshot,
         created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
       RETURNING
         id,
         dataset_id,
         version_number,
         storage_key,
         file_size_bytes,
         schema_snapshot,
         created_at`,
      [
        organizationId,
        datasetId,
        versionNumber,
        storageKey,
        fileSizeBytes,
        JSON.stringify({
          columns: cleanedColumns,
          rowCount: cleanedRowCount,
        }),
        userId,
      ],
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return {
      ...inserted.rows[0],
      originalRowCount,
      cleanedRowCount,
      rowsRemoved: originalRowCount - cleanedRowCount,
      duplicatesRemoved: pythonResult.duplicates_removed,
    };
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK").catch(() => undefined);
    }

    // Remove the new file if registering its version failed.
    await fs.unlink(newFilePath).catch(() => undefined);

    throw error;
  } finally {
    client.release();
  }
}

export async function listCleanedDatasetVersions(
  organizationId: string,
  datasetId: string,
) {
  const result = await pool.query(
    `SELECT
       dv.id,
       dv.dataset_id,
       dv.version_number,
       dv.storage_key,
       dv.file_size_bytes,
       dv.schema_snapshot,
       dv.created_at
     FROM public.dataset_versions dv
     INNER JOIN public.datasets d
       ON d.id = dv.dataset_id
       AND d.organization_id = dv.organization_id
     WHERE dv.dataset_id = $1
       AND dv.organization_id = $2
       AND d.status <> 'deleted'
     ORDER BY dv.version_number DESC`,
    [datasetId, organizationId],
  );

  return result.rows;
}

export async function getCleanedDatasetVersionFile(
  organizationId: string,
  datasetId: string,
  versionId: string,
) {
  const result = await pool.query<{
    storage_key: string;
    version_number: number;
  }>(
    `SELECT
       dv.storage_key,
       dv.version_number
     FROM public.dataset_versions dv
     INNER JOIN public.datasets d
       ON d.id = dv.dataset_id
       AND d.organization_id = dv.organization_id
     WHERE dv.id = $1
       AND dv.dataset_id = $2
       AND dv.organization_id = $3
       AND d.status <> 'deleted'
     LIMIT 1`,
    [versionId, datasetId, organizationId],
  );

  const version = result.rows[0];

  if (!version) {
    throw new Error("DATASET_VERSION_NOT_FOUND");
  }

  const filename = path.basename(version.storage_key);

  if (!filename || filename === "." || filename === "..") {
    throw new Error("INVALID_STORAGE_KEY");
  }

  const uploadDirectory = path.resolve(process.cwd(), "uploads", "datasets");

  const filePath = path.resolve(uploadDirectory, filename);

  if (path.dirname(filePath) !== uploadDirectory) {
    throw new Error("INVALID_STORAGE_PATH");
  }

  try {
    await fs.access(filePath);
  } catch {
    throw new Error("VERSION_FILE_NOT_FOUND");
  }

  return {
    filePath,
    filename: `cleaned-dataset-v${version.version_number}.csv`,
    versionNumber: version.version_number,
  };
}
