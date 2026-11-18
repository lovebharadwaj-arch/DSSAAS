import fs from "node:fs/promises";
import path from "node:path";
import { pool } from "../config/postragesql.ts";
import {
  cleanCsvWithPython,
  type PythonDataCleaningOptions,
} from "./dataCleaningPython.service.ts";

export interface CleaningOptions {
  removeDuplicates?: boolean;
  missingValues?: "keep" | "drop_rows" | "fill_empty";
  trimWhitespace?: boolean;
  removeEmptyRows?: boolean;
  removeEmptyColumns?: boolean;
  missingStrategies?: Record<string, unknown>;
  columnFilters?: Array<{
    id?: string;
    column: string;
    operator:
      | "equals"
      | "not_equals"
      | "contains"
      | "not_contains"
      | "greater_than"
      | "greater_than_or_equal"
      | "less_than"
      | "less_than_or_equal"
      | "is_empty"
      | "is_not_empty";
    value?: string;
  }>;
}

interface CleaningResult {
  datasetId: string;
  columns: string[];
  originalRowCount: number;
  cleanedRowCount: number;
  duplicatesRemoved: number;
  rowsWithMissingValues: number;
  preview: string[][];
}

export async function previewDataCleaning(
  organizationId: string,
  datasetId: string,
  options: CleaningOptions,
): Promise<CleaningResult> {
  // 1. Verify the dataset belongs to this organization.
  const result = await pool.query(
    `SELECT storage_key
     FROM public.datasets
     WHERE id = $1
       AND organization_id = $2
       AND status <> 'deleted'
     LIMIT 1`,
    [datasetId, organizationId],
  );

  if (result.rows.length === 0) {
    throw new Error("DATASET_NOT_FOUND");
  }

  const storageKey = result.rows[0].storage_key as string | null;

  if (!storageKey) {
    throw new Error("DATASET_FILE_NOT_FOUND");
  }

  // 2. Resolve the existing upload path.
  const filePath = path.join(
    process.cwd(),
    "uploads",
    "datasets",
    path.basename(storageKey),
  );

  let csvBuffer: Buffer;

  try {
    csvBuffer = await fs.readFile(filePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;

    if (code === "ENOENT" || code === "ENOTDIR") {
      throw new Error("DATASET_FILE_NOT_FOUND");
    }

    throw error;
  }

  // 3. Send the original CSV and cleaning options to Python.
  const pythonOptions: PythonDataCleaningOptions = {
    removeDuplicates: options.removeDuplicates ?? false,
    missingValues: options.missingValues ?? "keep",
    trimWhitespace: options.trimWhitespace ?? true,
    removeEmptyRows: options.removeEmptyRows ?? false,
    removeEmptyColumns: options.removeEmptyColumns ?? false,
    missingStrategies: options.missingStrategies ?? {},
    columnFilters: options.columnFilters ?? [],
  };

  const pythonResult = await cleanCsvWithPython(
    csvBuffer,
    path.basename(storageKey),
    pythonOptions,
  );

  // 4. Convert Python's preview objects into the existing
  // string[][] response format expected by the frontend.
  const preview = pythonResult.preview.map((row) =>
    pythonResult.columns.map((column) => {
      const value = row[column];
      return value === null || value === undefined ? "" : String(value);
    }),
  );

  // 5. Return the existing response structure.
  return {
    datasetId,
    columns: pythonResult.columns,
    originalRowCount: pythonResult.original_rows,
    cleanedRowCount: pythonResult.cleaned_rows,
    duplicatesRemoved: pythonResult.duplicates_removed,
    rowsWithMissingValues: pythonResult.rows_with_missing_values,
    preview,
  };
}
