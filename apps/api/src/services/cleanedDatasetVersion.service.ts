import { parse } from "csv-parse/sync";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { pool } from "../config/postragesql.ts";

export interface SaveCleanedDatasetOptions {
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

function stringifyCsv(records: string[][]): string {
  return (
    records
      .map((row) =>
        row
          .map((value) => {
            const escaped = value.replace(/"/g, '""');

            return /[",\r\n]/.test(escaped) ? `"${escaped}"` : escaped;
          })
          .join(","),
      )
      .join("\r\n") + "\r\n"
  );
}

function cleanRows(
  columns: string[],
  rows: string[][],
  options: SaveCleanedDatasetOptions,
): { columns: string[]; rows: string[][] } {
  let cleanedColumns = [...columns];
  let cleaned = rows.map((row) => [...row]);

  // 1. Trim leading and trailing whitespace.
  if (options.trimWhitespace) {
    cleaned = cleaned.map((row) => row.map((value) => value.trim()));
  }

  // 2. Remove rows where every cell is empty.
  if (options.removeEmptyRows) {
    cleaned = cleaned.filter((row) => row.some((value) => value.trim() !== ""));
  }

  // 3. Remove columns where every data cell is empty.
  if (options.removeEmptyColumns && cleaned.length > 0) {
    const columnsToKeep = cleanedColumns
      .map((_, index) => index)
      .filter((index) => cleaned.some((row) => row[index].trim() !== ""));

    if (columnsToKeep.length === 0) {
      throw new Error("NO_COLUMNS_REMAIN");
    }

    cleanedColumns = columnsToKeep.map((index) => cleanedColumns[index]);

    cleaned = cleaned.map((row) => columnsToKeep.map((index) => row[index]));
  }

  // 4. Handle missing values.
  if (options.missingValues === "drop_rows") {
    cleaned = cleaned.filter((row) =>
      row.every((value) => value.trim() !== ""),
    );
  } else if (options.missingValues === "fill_empty") {
    cleaned = cleaned.map((row) =>
      row.map((value) => (value.trim() === "" ? "N/A" : value)),
    );
  }

  // 5. Remove duplicate rows.
  if (options.removeDuplicates) {
    const seen = new Set<string>();

    cleaned = cleaned.filter((row) => {
      const key = JSON.stringify(row.map((value) => value.trim()));

      if (seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    });
  }

  return {
    columns: cleanedColumns,
    rows: cleaned,
  };
}

export async function saveCleanedDatasetVersion(
  organizationId: string,
  datasetId: string,
  userId: string,
  options: SaveCleanedDatasetOptions,
) {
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

  const originalPath = path.join(
    process.cwd(),
    "uploads",
    "datasets",
    path.basename(original.rows[0].storage_key),
  );

  const csvText = await fs.readFile(originalPath, "utf8");

  const records = parse(csvText, {
    bom: true,
    skip_empty_lines: true,
    relax_column_count: false,
    max_record_size: 1024 * 1024,
  }) as string[][];

  if (records.length === 0 || records[0].length === 0) {
    throw new Error("EMPTY_CSV");
  }

  const columns = records[0].map((column) => column.trim());

  if (
    columns.some((column) => !column) ||
    new Set(columns).size !== columns.length
  ) {
    throw new Error("INVALID_CSV");
  }

  const rows = records.slice(1);

  if (rows.some((row) => row.length !== columns.length)) {
    throw new Error("INVALID_CSV");
  }

  const cleaned = cleanRows(columns, rows, options);

  const cleanedRows = cleaned.rows;
  const cleanedColumns = cleaned.columns;

  const cleanedCsv = stringifyCsv([cleanedColumns, ...cleanedRows]);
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

    // Lock the dataset row so concurrent saves serialize
    // version-number allocation for this dataset.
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

    const versionResult = await client.query<{ next_version: number }>(
      `SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
       FROM public.dataset_versions
       WHERE dataset_id = $1`,
      [datasetId],
    );

    const versionNumber = Number(versionResult.rows[0].next_version);

    const fileSizeBytes = Buffer.byteLength(cleanedCsv, "utf8");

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
          rowCount: cleanedRows.length,
        }),
        userId,
      ],
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return {
      ...inserted.rows[0],
      originalRowCount: rows.length,
      cleanedRowCount: cleanedRows.length,
      rowsRemoved: rows.length - cleanedRows.length,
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
