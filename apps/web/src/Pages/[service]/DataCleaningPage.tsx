import {
  AlertCircle,
  CheckCircle2,
  Database,
  LoaderCircle,
  Save,
  Sparkles,
  Trash2,
  WandSparkles,
} from "lucide-react";

import { useEffect, useState } from "react";

import PageHeader from "../../component/dashboard/PageHeader";
import {
  previewDataCleaning,
  saveCleanedDatasetVersion,
  type CleaningOptions,
  type CleaningPreview,
  type MissingValueStrategy,
} from "../../service/dataCleaningService";
import { listDatasets, type DatasetRecord } from "../../service/datasetService";

export default function DataCleaningPage() {
  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [selectedDataset, setSelectedDataset] = useState("");

  const [options, setOptions] = useState<CleaningOptions>({
    removeDuplicates: false,
    missingValues: "keep",
    trimWhitespace: false,
    removeEmptyRows: false,
    removeEmptyColumns: false,
  });

  const [preview, setPreview] = useState<CleaningPreview | null>(null);

  const [loadingDatasets, setLoadingDatasets] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const organizationId = sessionStorage.getItem("organizationId") ?? "";

  const token =
    localStorage.getItem("auth_token") ??
    sessionStorage.getItem("accessToken") ??
    "";

  useEffect(() => {
    async function loadDatasets() {
      if (!organizationId || !token) {
        setError("Your session is missing. Please log in again.");
        return;
      }

      setLoadingDatasets(true);
      setError("");

      try {
        const result = await listDatasets(token, organizationId);

        const csvDatasets = result.filter(
          (dataset) =>
            dataset.status !== "deleted" &&
            (dataset.original_filename ?? dataset.name ?? "")
              .toLowerCase()
              .endsWith(".csv"),
        );

        setDatasets(csvDatasets);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load datasets.",
        );
      } finally {
        setLoadingDatasets(false);
      }
    }

    void loadDatasets();
  }, [organizationId, token]);

  function updateOptions(
    key: keyof CleaningOptions,
    value: boolean | MissingValueStrategy,
  ) {
    setOptions((previous) => ({
      ...previous,
      [key]: value,
    }));

    setPreview(null);
    setSuccess("");
    setError("");
  }

  async function handlePreview() {
    if (!selectedDataset) {
      setError("Please select a dataset first.");
      return;
    }

    setPreviewLoading(true);
    setError("");
    setSuccess("");
    setPreview(null);

    try {
      const result = await previewDataCleaning(
        organizationId,
        selectedDataset,
        token,
        options,
      );

      setPreview(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to generate cleaning preview.",
      );
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleSave() {
    if (!selectedDataset || !preview) {
      setError("Generate a cleaning preview before saving.");
      return;
    }

    setSaveLoading(true);
    setError("");
    setSuccess("");

    try {
      const result = await saveCleanedDatasetVersion(
        organizationId,
        selectedDataset,
        token,
        options,
      );

      setSuccess(
        `Cleaned dataset saved successfully as version v${result.data.version_number}.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save the cleaned dataset.",
      );
    } finally {
      setSaveLoading(false);
    }
  }

  const selectedDatasetRecord = datasets.find(
    (dataset) => dataset.id === selectedDataset,
  );

  return (
    <>
      <PageHeader
        eyebrow="DATA PREPARATION"
        title="Data Cleaning"
        subtitle="Inspect data quality, handle missing values, remove duplicates, and save clean dataset versions."
      />

      {error && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          {success}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-5">
          {/* Dataset selection */}
          <section className="panel p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-indigo-500/10 p-3 text-indigo-300">
                <Database size={20} />
              </div>

              <div>
                <h2 className="font-semibold text-white">Select dataset</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Choose an uploaded CSV dataset to clean.
                </p>
              </div>
            </div>

            <select
              value={selectedDataset}
              onChange={(event) => {
                setSelectedDataset(event.target.value);
                setPreview(null);
                setError("");
                setSuccess("");
              }}
              disabled={loadingDatasets}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white outline-none focus:border-indigo-500">
              <option value="">
                {loadingDatasets ? "Loading datasets..." : "Select a dataset"}
              </option>

              {datasets.map((dataset) => (
                <option key={dataset.id} value={dataset.id}>
                  {dataset.original_filename ?? dataset.name ?? dataset.id}
                </option>
              ))}
            </select>

            {!loadingDatasets && datasets.length === 0 && (
              <p className="mt-3 text-xs text-amber-300">
                No uploaded CSV datasets found. Upload a CSV from the Datasets
                page first.
              </p>
            )}

            {selectedDatasetRecord && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                  <div className="text-xs text-slate-500">Original rows</div>
                  <div className="mt-1 font-semibold text-white">
                    {selectedDatasetRecord.row_count ?? "—"}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                  <div className="text-xs text-slate-500">Columns</div>
                  <div className="mt-1 font-semibold text-white">
                    {selectedDatasetRecord.column_count ?? "—"}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Cleaning options */}
          <section className="panel p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-violet-500/10 p-3 text-violet-300">
                <WandSparkles size={20} />
              </div>

              <div>
                <h2 className="font-semibold text-white">
                  Cleaning operations
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Configure how your dataset should be cleaned.
                </p>
              </div>
            </div>

            {/* Missing values */}
            <div className="border-b border-slate-800 pb-5">
              <label className="text-sm font-medium text-slate-200">
                Handle missing values
              </label>

              <p className="mb-3 mt-1 text-xs text-slate-500">
                Choose how rows containing empty cells should be handled.
              </p>

              <select
                value={options.missingValues}
                onChange={(event) =>
                  updateOptions(
                    "missingValues",
                    event.target.value as MissingValueStrategy,
                  )
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white outline-none focus:border-indigo-500">
                <option value="keep">Keep missing values</option>
                <option value="drop_rows">
                  Remove rows with missing values
                </option>
                <option value="fill_empty">
                  Replace missing values with N/A
                </option>
              </select>
            </div>

            {/* Duplicate rows */}
            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/40 p-4">
              <input
                type="checkbox"
                checked={options.removeDuplicates}
                onChange={(event) =>
                  updateOptions("removeDuplicates", event.target.checked)
                }
                className="mt-1 accent-indigo-500"
              />

              <div className="flex-1">
                <div className="flex items-center gap-2 text-sm font-medium text-white">
                  <Trash2 size={15} className="text-rose-300" />
                  Remove duplicate rows
                </div>

                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Keep the first occurrence of each identical row.
                </p>
              </div>
            </label>
            {/* Trim whitespace */}
            <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/40 p-4">
              <input
                type="checkbox"
                checked={options.trimWhitespace}
                onChange={(event) =>
                  updateOptions("trimWhitespace", event.target.checked)
                }
                className="mt-1 accent-indigo-500"
              />

              <div className="flex-1">
                <div className="flex items-center gap-2 text-sm font-medium text-white">
                  <WandSparkles size={15} className="text-violet-300" />
                  Trim whitespace
                </div>

                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Remove leading and trailing spaces from every cell.
                </p>
              </div>
            </label>
            {/* Remove empty rows */}
            <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/40 p-4">
              <input
                type="checkbox"
                checked={options.removeEmptyRows}
                onChange={(event) =>
                  updateOptions("removeEmptyRows", event.target.checked)
                }
                className="mt-1 accent-indigo-500"
              />

              <div className="flex-1">
                <div className="flex items-center gap-2 text-sm font-medium text-white">
                  <Trash2 size={15} className="text-rose-300" />
                  Remove empty rows
                </div>

                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Remove rows where every column is empty. Partially completed
                  rows are preserved.
                </p>
              </div>
            </label>
            {/* Remove empty columns */}
            <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/40 p-4">
              <input
                type="checkbox"
                checked={options.removeEmptyColumns}
                onChange={(event) =>
                  updateOptions("removeEmptyColumns", event.target.checked)
                }
                className="mt-1 accent-indigo-500"
              />

              <div className="flex-1">
                <div className="flex items-center gap-2 text-sm font-medium text-white">
                  <Trash2 size={15} className="text-rose-300" />
                  Remove empty columns
                </div>

                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Remove columns where every data cell is empty. Columns
                  containing at least one value will be preserved.
                </p>
              </div>
            </label>
            <button
              type="button"
              onClick={handlePreview}
              disabled={!selectedDataset || previewLoading || saveLoading}
              className="primary-button mt-5 w-full justify-center disabled:cursor-not-allowed disabled:opacity-50">
              {previewLoading ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Sparkles size={16} />
              )}
              {previewLoading ? "Analyzing dataset..." : "Preview cleaning"}
            </button>
          </section>
        </div>

        {/* Overview */}
        <div className="space-y-5">
          <section className="panel p-5 sm:p-6">
            <h2 className="font-semibold text-white">Cleaning overview</h2>

            <p className="mt-1 text-xs text-slate-500">
              Results from your latest cleaning preview.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              {[
                {
                  label: "Original rows",
                  value: preview?.originalRowCount,
                  color: "text-sky-300",
                },
                {
                  label: "Cleaned rows",
                  value: preview?.cleanedRowCount,
                  color: "text-emerald-300",
                },
                {
                  label: "Duplicates removed",
                  value: preview?.duplicatesRemoved,
                  color: "text-amber-300",
                },
                {
                  label: "Rows with missing values",
                  value: preview?.rowsWithMissingValues,
                  color: "text-rose-300",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <div className={`text-2xl font-bold ${item.color}`}>
                    {item.value ?? "—"}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>

            {preview && (
              <div className="mt-4 rounded-xl bg-slate-900/70 p-4">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Rows removed</span>
                  <span className="font-semibold text-white">
                    {preview.originalRowCount - preview.cleanedRowCount}
                  </span>
                </div>

                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-emerald-400"
                    style={{
                      width: `${
                        preview.originalRowCount > 0
                          ? (preview.cleanedRowCount /
                              preview.originalRowCount) *
                            100
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}
          </section>

          <section className="panel p-5 sm:p-6">
            <h2 className="font-semibold text-white">Save cleaned dataset</h2>

            <p className="mt-2 text-xs leading-5 text-slate-500">
              Save your cleaned data as a new dataset version. Your original
              uploaded file will not be overwritten.
            </p>

            <button
              type="button"
              onClick={handleSave}
              disabled={!preview || saveLoading || previewLoading}
              className="secondary-button mt-5 w-full justify-center disabled:cursor-not-allowed disabled:opacity-50">
              {saveLoading ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              {saveLoading ? "Saving version..." : "Save cleaned version"}
            </button>
          </section>
        </div>
      </div>

      {/* Preview table */}
      {preview && (
        <section className="panel mt-5 overflow-hidden">
          <div className="border-b border-slate-800 p-5">
            <h2 className="font-semibold text-white">Cleaned data preview</h2>
            <p className="mt-1 text-xs text-slate-500">
              Showing up to 100 rows from the cleaning result.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead className="bg-slate-900/70">
                <tr>
                  <th className="px-4 py-3 text-slate-400">#</th>
                  {preview.columns.map((column) => (
                    <th
                      key={column}
                      className="whitespace-nowrap px-4 py-3 font-semibold text-slate-300">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {preview.preview.map((row, rowIndex) => (
                  <tr
                    key={rowIndex}
                    className="border-t border-slate-800/70 hover:bg-slate-800/30">
                    <td className="px-4 py-3 text-slate-500">{rowIndex + 1}</td>

                    {row.map((value, columnIndex) => (
                      <td
                        key={columnIndex}
                        className="max-w-[240px] truncate px-4 py-3 text-slate-300"
                        title={value}>
                        {value || (
                          <span className="italic text-rose-300">Missing</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {preview.cleanedRowCount > preview.preview.length && (
            <div className="border-t border-slate-800 px-5 py-3 text-xs text-slate-500">
              Showing {preview.preview.length} of {preview.cleanedRowCount}{" "}
              rows.
            </div>
          )}

          {preview.preview.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-500">
              No rows remain after applying the selected cleaning operations.
            </div>
          )}
        </section>
      )}
    </>
  );
}
