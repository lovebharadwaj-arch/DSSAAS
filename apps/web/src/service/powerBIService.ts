const ML_API_URL = import.meta.env.VITE_ML_API_URL ?? "http://127.0.0.1:8000";
const API_URL = (
  import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
).replace(/\/+$/, "");

async function powerBIRequest<T>(endpoint: string, body: unknown): Promise<T> {
  const response = await fetch(
    `${ML_API_URL.replace(/\/+$/, "")}/powerbi/${endpoint}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.detail ?? "Power BI request failed");
  return result as T;
}

async function dashboardRequest<T>(
  organizationId: string,
  token: string,
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (!(options.body instanceof FormData) && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  const response = await fetch(
    `${API_URL}/organizations/${encodeURIComponent(organizationId)}/dashboards${path}`,
    { ...options, headers },
  );
  if (response.status === 204) return undefined as T;
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.message ?? "Dashboard request failed");
  return result as T;
}

export interface PowerBIColumn {
  name: string;
  type: string;
  non_null_count: number;
  null_count: number;
  unique_count: number;
}

export interface PowerBIProfile {
  columns: Record<
    string,
    {
      count: number;
      missing: number;
      unique: number;
      min: number | null;
      max: number | null;
      mean: number | null;
      median: number | null;
    }
  >;
}

export interface PowerBIAnalyzeResult {
  row_count: number;
  columns: string[];
  rows: Record<string, unknown>[];
}

export interface BiDashboard {
  id: string;
  name: string;
  description?: string | null;
  dataset_id?: string | null;
  config: Record<string, unknown>;
  status: "draft" | "published" | "archived";
  version: number;
  is_shared: boolean;
  created_at: string;
  updated_at: string;
}

export const powerBIService = {
  inspect: (rows: Record<string, unknown>[]) =>
    powerBIRequest<{
      success: boolean;
      row_count: number;
      column_count: number;
      columns: PowerBIColumn[];
    }>("inspect", { rows }),
  profile: (rows: Record<string, unknown>[]) =>
    powerBIRequest<{ success: boolean } & PowerBIProfile>("profile", { rows }),
  analyze: (body: Record<string, unknown>) =>
    powerBIRequest<{ success: boolean } & PowerBIAnalyzeResult>(
      "analyze",
      body,
    ),
  visual: (body: Record<string, unknown>) =>
    powerBIRequest<{
      success: boolean;
      chart_type: string;
      category: string;
      value: string;
      data: Record<string, unknown>[];
    }>("visual", body),
  export: async (
    rows: Record<string, unknown>[],
    name: string,
    format: "csv" | "json" | "powerbi-schema",
  ) => {
    const response = await fetch(
      `${ML_API_URL.replace(/\/+$/, "")}/powerbi/export`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, name, format }),
      },
    );
    if (!response.ok) throw new Error("Unable to export Power BI data");
    const blob = await response.blob();
    const disposition = response.headers.get("Content-Disposition") ?? "";
    const filename =
      disposition.match(/filename="([^"]+)"/)?.[1] ??
      `${name}.${format === "csv" ? "csv" : "json"}`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};

export const biDashboardService = {
  list: (organizationId: string, token: string) =>
    dashboardRequest<{ success: boolean; data: BiDashboard[] }>(
      organizationId,
      token,
      "",
    ),
  get: (organizationId: string, token: string, id: string) =>
    dashboardRequest<{ success: boolean; data: BiDashboard }>(
      organizationId,
      token,
      `/${encodeURIComponent(id)}`,
    ),
  create: (
    organizationId: string,
    token: string,
    body: Record<string, unknown>,
  ) =>
    dashboardRequest<{ success: boolean; data: BiDashboard }>(
      organizationId,
      token,
      "",
      { method: "POST", body: JSON.stringify(body) },
    ),
  update: (
    organizationId: string,
    token: string,
    id: string,
    body: Record<string, unknown>,
  ) =>
    dashboardRequest<{ success: boolean; data: BiDashboard }>(
      organizationId,
      token,
      `/${encodeURIComponent(id)}`,
      { method: "PATCH", body: JSON.stringify(body) },
    ),
  duplicate: (organizationId: string, token: string, id: string) =>
    dashboardRequest<{ success: boolean; data: BiDashboard }>(
      organizationId,
      token,
      `/${encodeURIComponent(id)}/duplicate`,
      { method: "POST" },
    ),
  remove: (organizationId: string, token: string, id: string) =>
    dashboardRequest<void>(
      organizationId,
      token,
      `/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    ),
  versions: (organizationId: string, token: string, id: string) =>
    dashboardRequest<{ success: boolean; data: unknown[] }>(
      organizationId,
      token,
      `/${encodeURIComponent(id)}/versions`,
    ),
};
