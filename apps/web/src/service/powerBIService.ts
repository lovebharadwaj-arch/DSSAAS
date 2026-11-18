const ML_API_URL = import.meta.env.VITE_ML_API_URL ?? "http://127.0.0.1:8000";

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
