import axios from "axios";
import FormData from "form-data";

export interface PythonDataCleaningOptions {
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

export interface PythonDataCleaningResponse {
  success: boolean;
  operation: string;
  original_rows: number;
  cleaned_rows: number;
  columns: string[];
  duplicates_removed: number;
  rows_with_missing_values: number;
  missing_report: Record<string, unknown>;
  actions: Record<string, unknown>[];
  operations: Record<string, unknown>[];
  preview: Record<string, unknown>[];
  cleaned_csv: string;
}

const mlServiceUrl = (
  process.env.ML_SERVICE_URL ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const timeoutMs = Number(process.env.ML_SERVICE_TIMEOUT_MS ?? 120000);

export async function cleanCsvWithPython(
  csvBuffer: Buffer,
  filename: string,
  options: PythonDataCleaningOptions,
): Promise<PythonDataCleaningResponse> {
  const form = new FormData();

  form.append("file", csvBuffer, {
    filename,
    contentType: "text/csv",
    knownLength: csvBuffer.length,
  });

  form.append("options", JSON.stringify(options));

  try {
    const response = await axios.post<PythonDataCleaningResponse>(
      `${mlServiceUrl}/data-cleaning/process`,
      form,
      {
        headers: form.getHeaders(),
        timeout: timeoutMs,
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
      },
    );

    return response.data;
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      if (error.code === "ECONNREFUSED") {
        throw new Error("The Python ML service is unavailable.");
      }

      if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
        throw new Error("Data cleaning timed out.");
      }

      const detail = error.response?.data?.detail;

      if (typeof detail === "string") {
        throw new Error(detail);
      }

      if (error.response) {
        throw new Error(
          `Python data cleaning failed with status ${error.response.status}.`,
        );
      }
    }

    throw error;
  }
}
