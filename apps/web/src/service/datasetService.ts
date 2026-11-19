import { apiRequest } from "../lib/api";
import type {
  DatasetPreviewData,
  DatasetProfile,
  PreviewResponse,
  ProfileApiResponse,
} from "../types";

export interface DatasetRecord {
  id: string;
  organization_id?: string;
  name?: string;
  description?: string;
  original_filename?: string;
  row_count?: number;
  column_count?: number;
  file_size_bytes?: number;
  status?: string;
  created_at?: string;
  updated_at?: string;
}

export interface DatasetVersion {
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

interface DatasetVersionsResponse {
  success: boolean;
  data: DatasetVersion[];
}

export interface DatasetListResponse {
  success: boolean;
  message?: string;
  data: DatasetRecord[];
}

export async function listDatasets(
  token: string,
  organizationId: string,
): Promise<DatasetRecord[]> {
  const result = await apiRequest<DatasetListResponse>(
    `/organizations/${encodeURIComponent(organizationId)}/datasets`,
    token,
  );

  return result.data ?? [];
}

export async function uploadDataset(
  token: string,
  organizationId: string,
  file: File,
): Promise<void> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("name", file.name);

  await apiRequest<{ message: string }>(
    `/organizations/${encodeURIComponent(organizationId)}/datasets`,
    token,
    {
      method: "POST",
      body: formData,
    },
  );
}

export async function previewDataset(
  token: string,
  organizationId: string,
  datasetId: string,
  limit = 20,
  versionId?: string,
): Promise<DatasetPreviewData> {
  const versionQuery = versionId
    ? `&versionId=${encodeURIComponent(versionId)}`
    : "";
  const result = await apiRequest<PreviewResponse>(
    `/organizations/${encodeURIComponent(organizationId)}/datasets/${encodeURIComponent(datasetId)}/preview?limit=${limit}${versionQuery}`,
    token,
  );

  return result.data;
}

export async function profileDataset(
  token: string,
  organizationId: string,
  datasetId: string,
  versionId?: string,
): Promise<DatasetProfile> {
  const versionQuery = versionId
    ? `?versionId=${encodeURIComponent(versionId)}`
    : "";
  const result = await apiRequest<ProfileApiResponse>(
    `/organizations/${encodeURIComponent(organizationId)}/datasets/${encodeURIComponent(datasetId)}/profile${versionQuery}`,
    token,
    { method: "POST" },
  );

  return result.data;
}

export async function deleteDataset(
  token: string,
  organizationId: string,
  datasetId: string,
): Promise<void> {
  await apiRequest<{ message: string }>(
    `organizations/${encodeURIComponent(organizationId)}/datasets/${encodeURIComponent(datasetId)}`,
    token,
    {
      method: "DELETE",
    },
  );
}

export async function listDatasetVersions(
  token: string,
  organizationId: string,
  datasetId: string,
): Promise<DatasetVersion[]> {
  const result = await apiRequest<DatasetVersionsResponse>(
    `/organizations/${encodeURIComponent(organizationId)}/datasets/${encodeURIComponent(datasetId)}/versions`,
    token,
  );

  return result.data ?? [];
}

export async function downloadDatasetVersion(
  token: string,
  organizationId: string,
  datasetId: string,
  versionId: string,
): Promise<void> {
  const API_BASE_URL =
    import.meta.env.VITE_API_URL || "http://localhost:5000/api";

  const endpoint =
    `/organizations/${encodeURIComponent(organizationId)}` +
    `/datasets/${encodeURIComponent(datasetId)}` +
    `/versions/${encodeURIComponent(versionId)}/download`;

  const response = await fetch(
    `${API_BASE_URL.replace(/\/+$/, "")}${endpoint}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    let message = "Unable to download dataset version.";

    try {
      const result = await response.json();
      message = result.message || message;
    } catch {
      // Keep the default error message.
    }

    throw new Error(message);
  }

  const blob = await response.blob();
  const downloadUrl = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = `cleaned-dataset-${datasetId}.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(downloadUrl);
}
