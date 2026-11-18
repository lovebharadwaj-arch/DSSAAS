import { apiRequest } from "../lib/api";

export type MissingValueStrategy = "keep" | "drop_rows" | "fill_empty";

export type ColumnMissingAction =
  | "keep"
  | "drop_rows"
  | "mean"
  | "median"
  | "mode"
  | "constant"
  | "custom";

export interface ColumnMissingStrategy {
  action: ColumnMissingAction;
  value?: string | number;
}

export type MissingStrategies = Record<string, ColumnMissingStrategy>;

export type ColumnFilterOperator =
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

export interface ColumnFilter {
  id: string;
  column: string;
  operator: ColumnFilterOperator;
  value?: string;
}

export interface CleaningOptions {
  removeDuplicates: boolean;
  missingValues: MissingValueStrategy;
  trimWhitespace?: boolean;
  removeEmptyRows: boolean;
  removeEmptyColumns?: boolean;
  missingStrategies?: MissingStrategies;
  columnFilters?: ColumnFilter[];
}

export interface CleaningPreview {
  datasetId: string;
  columns: string[];
  originalRowCount: number;
  cleanedRowCount: number;
  duplicatesRemoved: number;
  rowsWithMissingValues: number;
  preview: string[][];
}

interface CleaningPreviewResponse {
  success: boolean;
  message: string;
  data: CleaningPreview;
}

export interface SavedCleanedVersion {
  id: string;
  dataset_id: string;
  version_number: number;
  storage_key: string;
  file_size_bytes: number;
  schema_snapshot: Record<string, unknown>;
  created_at: string;
  originalRowCount: number;
  cleanedRowCount: number;
  rowsRemoved: number;
  duplicatesRemoved?: number;
}

export interface SaveCleanedVersionResponse {
  success: boolean;
  message: string;
  data: SavedCleanedVersion;
}

export async function previewDataCleaning(
  organizationId: string,
  datasetId: string,
  token: string,
  options: CleaningOptions,
): Promise<CleaningPreview> {
  const response = await apiRequest<CleaningPreviewResponse>(
    `/organizations/${encodeURIComponent(organizationId)}/datasets/${encodeURIComponent(datasetId)}/clean/preview`,
    token,
    {
      method: "POST",
      body: JSON.stringify(options),
    },
  );

  return response.data;
}

export async function saveCleanedDatasetVersion(
  organizationId: string,
  datasetId: string,
  token: string,
  options: CleaningOptions,
): Promise<SaveCleanedVersionResponse> {
  return apiRequest<SaveCleanedVersionResponse>(
    `/organizations/${encodeURIComponent(organizationId)}/datasets/${encodeURIComponent(datasetId)}/clean/save`,
    token,
    {
      method: "POST",
      body: JSON.stringify(options),
    },
  );
}
