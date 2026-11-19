import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileCheck2,
  Save,
  Sparkles,
  UploadCloud,
  WandSparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import PageHeader from "../../component/dashboard/PageHeader";
import {
  correctCsvFile,
  downloadCorrectedCsv,
  type CsvCorrectionResult,
} from "../../service/csvServiceCorrector";
import {
  previewDataCleaning,
  saveCleanedDatasetVersion,
  type CleaningOptions,
  type CleaningPreview,
} from "../../service/dataCleaningService";
import { listDatasets, type DatasetRecord } from "../../service/datasetService";

function parseCsvRows(csv: string, limit = 8) {
  const lines = csv
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter(Boolean);
  return lines
    .slice(0, limit)
    .map(
      (line) =>
        line.match(/("(?:[^"]|"")*"|[^,]*)/g)?.filter((cell) => cell !== "") ??
        [],
    );
}

export default function CsvCorrectorPageRedesign() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<"file" | "dataset">("file");
  const [file, setFile] = useState<File | null>(null);
  const [originalCsv, setOriginalCsv] = useState("");
  const [standaloneResult, setStandaloneResult] =
    useState<CsvCorrectionResult | null>(null);
  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [selectedDataset, setSelectedDataset] = useState("");
  const [preview, setPreview] = useState<CleaningPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [options, setOptions] = useState<CleaningOptions>({
    removeDuplicates: true,
    missingValues: "keep",
    trimWhitespace: true,
    removeEmptyRows: false,
    removeEmptyColumns: false,
  });

  const organizationId = sessionStorage.getItem("organizationId") ?? "";
  const token =
    sessionStorage.getItem("accessToken") ??
    localStorage.getItem("auth_token") ??
    "";

  useEffect(() => {
    if (!organizationId || !token) return;
    void listDatasets(token, organizationId)
      .then((records) =>
        setDatasets(records.filter((item) => item.status !== "deleted")),
      )
      .catch(() => setDatasets([]));
  }, [organizationId, token]);

  const beforeRows = useMemo(() => parseCsvRows(originalCsv), [originalCsv]);
  const afterRows = useMemo(
    () => parseCsvRows(standaloneResult?.corrected_csv ?? ""),
    [standaloneResult],
  );

  async function selectFile(selected?: File) {
    if (!selected) return;
    if (!/\.(csv|tsv|txt)$/i.test(selected.name)) {
      setError("Choose a CSV, TSV, or TXT file.");
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setError("The maximum file size is 10 MB.");
      return;
    }
    setFile(selected);
    setStandaloneResult(null);
    setError("");
    setSuccess("");
    setOriginalCsv(await selected.text());
  }

  async function runStandaloneCorrection() {
    if (!file) return;
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const result = await correctCsvFile(file, {
        trimWhitespace: options.trimWhitespace,
        removeDuplicates: options.removeDuplicates,
        standardizeText: true,
        missingStrategy:
          options.missingValues === "drop_rows"
            ? "none"
            : options.missingValues === "fill_empty"
              ? "empty"
              : "none",
      });
      setStandaloneResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Correction failed.");
    } finally {
      setLoading(false);
    }
  }

  async function previewManagedDataset() {
    if (!selectedDataset) {
      setError("Select a managed dataset first.");
      return;
    }
    setLoading(true);
    setError("");
    setSuccess("");
    setPreview(null);
    try {
      setPreview(
        await previewDataCleaning(
          organizationId,
          selectedDataset,
          token,
          options,
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to preview cleaning.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function saveManagedVersion() {
    if (!selectedDataset || !preview) {
      setError("Generate a preview before saving a cleaned version.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await saveCleanedDatasetVersion(
        organizationId,
        selectedDataset,
        token,
        options,
      );
      setSuccess(
        `Saved cleaned dataset as version v${response.data.version_number}. Original data was preserved.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save the cleaned version.",
      );
    } finally {
      setSaving(false);
    }
  }

  const reset = () => {
    setFile(null);
    setOriginalCsv("");
    setStandaloneResult(null);
    setPreview(null);
    setError("");
    setSuccess("");
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <>
      <PageHeader
        eyebrow="DATA QUALITY & CLEANING"
        title="CSV Corrector"
        subtitle="Prepare reliable, consistent datasets without changing the original."
        action="Reset"
        onAction={reset}
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,.65fr)]">
        <div className="space-y-5">
          <section className="panel p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-white">
                  Choose a data source
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Upload a file or clean a managed dataset.
                </p>
              </div>
              <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-1">
                {(["file", "dataset"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setSource(item);
                      setError("");
                      setSuccess("");
                    }}
                    className={`rounded-md px-3 py-2 text-xs font-semibold ${source === item ? "bg-indigo-500 text-white" : "text-slate-400"}`}>
                    {item === "file" ? "Upload file" : "Managed dataset"}
                  </button>
                ))}
              </div>
            </div>

            {source === "file" ? (
              <label
                className="upload-drop"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  void selectFile(event.dataTransfer.files?.[0]);
                }}>
                <input
                  ref={inputRef}
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={(event) => void selectFile(event.target.files?.[0])}
                />
                <div className="upload-icon">
                  <UploadCloud size={25} />
                </div>
                <div className="mt-3 text-sm font-semibold text-white">
                  {file?.name ?? "Drop a CSV here"}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  or click to browse · max 10 MB
                </div>
              </label>
            ) : (
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-400">
                  Dataset
                </label>
                <select
                  value={selectedDataset}
                  onChange={(event) => {
                    setSelectedDataset(event.target.value);
                    setPreview(null);
                  }}
                  className="dark-select w-full">
                  <option value="">Select from dataset management</option>
                  {datasets.map((dataset) => (
                    <option key={dataset.id} value={dataset.id}>
                      {dataset.original_filename ?? dataset.name ?? dataset.id}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          <section className="panel p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-violet-500/10 p-2.5 text-violet-300">
                <WandSparkles size={18} />
              </div>
              <div>
                <h2 className="font-semibold text-white">Cleaning strategy</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Configure transformations that should be applied.
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                [
                  "trimWhitespace",
                  "Trim whitespace",
                  "Remove leading and trailing spaces",
                ],
                [
                  "removeDuplicates",
                  "Remove duplicates",
                  "Keep one copy of identical rows",
                ],
                [
                  "removeEmptyRows",
                  "Remove empty rows",
                  "Discard fully blank records",
                ],
                [
                  "removeEmptyColumns",
                  "Remove empty columns",
                  "Discard fully blank fields",
                ],
              ].map(([key, label, description]) => (
                <label key={key} className="option-row">
                  <input
                    type="checkbox"
                    checked={Boolean(options[key as keyof CleaningOptions])}
                    onChange={(event) =>
                      setOptions((current) => ({
                        ...current,
                        [key]: event.target.checked,
                      }))
                    }
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-200">
                      {label}
                    </div>
                    <div className="mt-1 text-[10px] text-slate-500">
                      {description}
                    </div>
                  </div>
                </label>
              ))}
            </div>
            <label className="mt-4 block text-xs text-slate-400">
              Missing values
              <select
                value={options.missingValues}
                onChange={(event) =>
                  setOptions((current) => ({
                    ...current,
                    missingValues: event.target
                      .value as CleaningOptions["missingValues"],
                  }))
                }
                className="dark-select mt-2 w-full">
                <option value="keep">Keep values unchanged</option>
                <option value="drop_rows">Drop affected rows</option>
                <option value="fill_empty">Replace with N/A</option>
              </select>
            </label>
            <button
              type="button"
              disabled={
                loading || (source === "file" ? !file : !selectedDataset)
              }
              onClick={() =>
                void (source === "file"
                  ? runStandaloneCorrection()
                  : previewManagedDataset())
              }
              className="primary-button mt-5">
              <Sparkles size={15} />
              {loading ? "Analyzing…" : "Preview correction"}
            </button>
          </section>

          {(standaloneResult || preview) && (
            <section className="panel p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-white">
                    Before & after preview
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Review the transformation before export or versioning.
                  </p>
                </div>
                {standaloneResult && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() =>
                      downloadCorrectedCsv(
                        standaloneResult.filename,
                        standaloneResult.corrected_csv,
                      )
                    }>
                    <Download size={14} />
                    Download
                  </button>
                )}
                {preview && (
                  <button
                    type="button"
                    disabled={saving}
                    className="secondary-button"
                    onClick={() => void saveManagedVersion()}>
                    <Save size={14} />
                    {saving ? "Saving…" : "Save version"}
                  </button>
                )}
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="min-w-0">
                  <div className="mb-2 text-xs font-semibold text-slate-400">
                    Before
                  </div>
                  <CsvPreview rows={preview ? [] : beforeRows} />
                </div>
                <div className="min-w-0">
                  <div className="mb-2 text-xs font-semibold text-emerald-300">
                    After
                  </div>
                  {preview ? (
                    <CsvPreview
                      rows={[preview.columns, ...preview.preview].map((row) =>
                        Array.isArray(row) ? row : [String(row)],
                      )}
                    />
                  ) : (
                    <CsvPreview rows={afterRows} />
                  )}
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
              <AlertTriangle size={16} className="mr-2 inline" />
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
              <CheckCircle2 size={16} className="mr-2 inline" />
              {success}
            </div>
          )}
          <section className="panel p-5">
            <div className="mb-4 flex items-center gap-2">
              <FileCheck2 size={17} className="text-indigo-300" />
              <h2 className="font-semibold text-white">Validation summary</h2>
            </div>
            {standaloneResult ? (
              <div className="grid grid-cols-2 gap-3">
                <Metric
                  label="Original rows"
                  value={standaloneResult.summary.original_rows}
                />
                <Metric
                  label="Corrected rows"
                  value={standaloneResult.summary.corrected_rows}
                />
                <Metric
                  label="Duplicates"
                  value={standaloneResult.summary.duplicates_removed}
                />
                <Metric
                  label="Missing"
                  value={standaloneResult.summary.missing_values_remaining}
                />
              </div>
            ) : preview ? (
              <div className="grid grid-cols-2 gap-3">
                <Metric
                  label="Original rows"
                  value={preview.originalRowCount}
                />
                <Metric label="Cleaned rows" value={preview.cleanedRowCount} />
                <Metric label="Duplicates" value={preview.duplicatesRemoved} />
                <Metric
                  label="Rows with missing"
                  value={preview.rowsWithMissingValues}
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-800 p-5 text-center text-xs text-slate-500">
                Run a preview to calculate quality metrics.
              </div>
            )}
          </section>
          <section className="panel p-5">
            <div className="mb-4 flex items-center gap-2">
              <Database size={17} className="text-sky-300" />
              <h2 className="font-semibold text-white">Data safety</h2>
            </div>
            <div className="space-y-3 text-xs text-slate-400">
              <p className="flex gap-2">
                <CheckCircle2 size={15} className="shrink-0 text-emerald-300" />
                Original files are never overwritten.
              </p>
              <p className="flex gap-2">
                <CheckCircle2 size={15} className="shrink-0 text-emerald-300" />
                Cleaned managed datasets are stored as versions.
              </p>
              <p className="flex gap-2">
                <ArrowRight size={15} className="shrink-0 text-indigo-300" />
                Cleaned versions can be used for analytics and ML training.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
      <div className="text-xl font-bold text-white">
        {value.toLocaleString()}
      </div>
      <div className="mt-1 text-[10px] text-slate-500">{label}</div>
    </div>
  );
}

function CsvPreview({ rows }: { rows: unknown[][] }) {
  if (!rows.length)
    return (
      <div className="rounded-xl border border-dashed border-slate-800 p-5 text-center text-xs text-slate-500">
        No preview
      </div>
    );
  const columns = rows[0] as unknown[];
  return (
    <div className="overflow-auto rounded-xl border border-slate-800">
      <table className="w-full min-w-[420px] text-left text-[11px]">
        <thead className="bg-slate-900">
          <tr>
            {columns.map((column, index) => (
              <th
                key={index}
                className="border-b border-slate-800 px-3 py-2 font-semibold text-slate-300">
                {String(column).replace(/^"|"$/g, "")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(1).map((row, rowIndex) => (
            <tr
              key={rowIndex}
              className="border-b border-slate-800/70 last:border-0">
              {columns.map((_, index) => (
                <td key={index} className="px-3 py-2 text-slate-400">
                  {String(row[index] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
