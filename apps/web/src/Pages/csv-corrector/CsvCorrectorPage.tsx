import {
  AlertCircle,
  Check,
  ChevronRight,
  CloudUpload,
  Download,
  FileCheck2,
  Layers3,
  SlidersHorizontal,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { useRef, useState } from "react";
import PageHeader from "../../component/dashboard/PageHeader";
import {
  correctCsvFile,
  downloadCorrectedCsv,
  type CsvCorrectionResult,
} from "../../service/csvServiceCorrector";

function cx(...values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(" ");
}

export default function CsvCorrectorPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [options, setOptions] = useState([
    "Trim whitespace",
    "Remove duplicate rows",
    "Standardize text",
  ]);
  const [missingStrategy, setMissingStrategy] = useState<
    "none" | "empty" | "mean" | "median" | "mode"
  >("none");
  const [result, setResult] = useState<CsvCorrectionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const toggle = (option: string) =>
    setOptions((prev) =>
      prev.includes(option)
        ? prev.filter((item) => item !== option)
        : [...prev, option],
    );

  function selectFile(selectedFile?: File) {
    if (!selectedFile) return;

    const validExtensions = [".csv", ".tsv", ".txt"];
    if (
      !validExtensions.some((extension) =>
        selectedFile.name.toLowerCase().endsWith(extension),
      )
    ) {
      setError("Only CSV, TSV, and TXT files are supported.");
      return;
    }

    if (selectedFile.size > 10 * 1024 * 1024) {
      setError("The maximum file size is 10 MB.");
      return;
    }

    setFile(selectedFile);
    setResult(null);
    setError("");
  }

  async function analyzeAndCorrect() {
    if (!file) return;

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const data = await correctCsvFile(file, {
        trimWhitespace: options.includes("Trim whitespace"),
        standardizeText: options.includes("Standardize text"),
        removeDuplicates: options.includes("Remove duplicate rows"),
        missingStrategy: options.includes("Handle missing values")
          ? missingStrategy
          : "none",
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV correction failed.");
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setFile(null);
    setResult(null);
    setError("");
    setMissingStrategy("none");
    setOptions([
      "Trim whitespace",
      "Remove duplicate rows",
      "Standardize text",
    ]);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <>
      <PageHeader
        eyebrow="DATA QUALITY"
        title="CSV Corrector"
        subtitle="Prepare cleaner, more consistent datasets before analysis and modeling."
      />
      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-5">
          <section className="panel p-5 sm:p-6">
            <div className="mb-5">
              <h2 className="font-semibold text-white">Upload your CSV</h2>
              <p className="mt-1 text-xs text-slate-500">
                Choose a file to analyze and correct
              </p>
            </div>
            <label
              className="upload-drop"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                selectFile(event.dataTransfer.files?.[0]);
              }}>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,.tsv,.txt"
                onChange={(event) => selectFile(event.target.files?.[0])}
              />
              <div className="upload-icon">
                <CloudUpload size={25} />
              </div>
              <div className="mt-3 text-sm font-semibold text-white">
                {file?.name || "Drag and drop your CSV file"}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                or click to browse · CSV, TSV, TXT · max 10 MB
              </div>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <span className="file-chip">.CSV</span>
                <span className="file-chip">.TSV</span>
                <span className="file-chip">.TXT</span>
              </div>
            </label>
            {file && (
              <p className="mt-3 text-xs text-slate-400">
                {file.name} · {(file.size / 1024).toFixed(1)} KB
              </p>
            )}
            {error && (
              <p role="alert" className="mt-3 text-sm text-red-400">
                {error}
              </p>
            )}
          </section>

          <section className="panel p-5 sm:p-6">
            <h2 className="font-semibold text-white">Correction options</h2>
            <p className="mt-1 text-xs text-slate-500">
              Select the cleanup operations you want to apply
            </p>
            <div className="mt-5 space-y-3">
              {[
                {
                  t: "Trim whitespace",
                  d: "Remove leading and trailing spaces",
                  i: WandSparkles,
                },
                {
                  t: "Remove duplicate rows",
                  d: "Identify and remove identical records",
                  i: Layers3,
                },
                {
                  t: "Standardize text",
                  d: "Normalize repeated whitespace in text",
                  i: SlidersHorizontal,
                },
                {
                  t: "Handle missing values",
                  d: "Choose how empty cells should be treated",
                  i: AlertCircle,
                },
              ].map((option) => {
                const Icon = option.i;
                return (
                  <label key={option.t} className="option-row">
                    <input
                      type="checkbox"
                      checked={options.includes(option.t)}
                      onChange={() => {
                        toggle(option.t);
                        if (
                          option.t === "Handle missing values" &&
                          options.includes(option.t)
                        ) {
                          setMissingStrategy("none");
                        }
                      }}
                    />
                    <div className="option-icon">
                      <Icon size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-200">
                        {option.t}
                      </div>
                      <div className="mt-1 text-[10px] leading-4 text-slate-500">
                        {option.d}
                      </div>
                    </div>
                    <ChevronRight size={14} className="text-slate-600" />
                  </label>
                );
              })}
            </div>

            {options.includes("Handle missing values") && (
              <label className="mt-4 block text-xs text-slate-400">
                Missing-value strategy
                <select
                  value={missingStrategy}
                  onChange={(event) =>
                    setMissingStrategy(
                      event.target.value as typeof missingStrategy,
                    )
                  }
                  className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
                  <option value="none">Leave missing values unchanged</option>
                  <option value="empty">Replace with empty strings</option>
                  <option value="mean">Fill numeric values using mean</option>
                  <option value="median">
                    Fill numeric values using median
                  </option>
                  <option value="mode">
                    Fill using the most frequent value
                  </option>
                </select>
              </label>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                className="primary-button"
                disabled={!file || loading}
                onClick={() => void analyzeAndCorrect()}>
                <WandSparkles size={15} />
                {loading ? "Analyzing & correcting..." : "Analyze & correct"}
              </button>
              <button className="secondary-button" onClick={reset}>
                Reset
              </button>
            </div>
            <p className="mt-3 text-[10px] text-slate-500">
              Selected: {options.length} operations
            </p>
          </section>
        </div>

        <div className="space-y-5">
          <section className="panel p-5">
            <h2 className="font-semibold text-white">Data quality overview</h2>
            <p className="mt-1 text-xs text-slate-500">
              {result
                ? "Results from the corrected dataset"
                : "Run a correction to calculate real metrics"}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {result
                ? [
                    {
                      label: "Original rows",
                      value: result.summary.original_rows,
                      tone: "text-sky-300",
                    },
                    {
                      label: "Corrected rows",
                      value: result.summary.corrected_rows,
                      tone: "text-emerald-300",
                    },
                    {
                      label: "Duplicates removed",
                      value: result.summary.duplicates_removed,
                      tone: "text-amber-300",
                    },
                    {
                      label: "Missing remaining",
                      value: result.summary.missing_values_remaining,
                      tone: "text-pink-300",
                    },
                    {
                      label: "Columns",
                      value: result.summary.columns,
                      tone: "text-indigo-300",
                    },
                    {
                      label: "Status",
                      value: result.valid ? "Valid" : "Review",
                      tone: result.valid
                        ? "text-emerald-300"
                        : "text-amber-300",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                      <div className={cx("text-xl font-bold", item.tone)}>
                        {typeof item.value === "number"
                          ? item.value.toLocaleString()
                          : item.value}
                      </div>
                      <div className="mt-1 text-[10px] text-slate-500">
                        {item.label}
                      </div>
                    </div>
                  ))
                : [
                    "Original rows",
                    "Corrected rows",
                    "Duplicates removed",
                    "Missing values",
                  ].map((label) => (
                    <div
                      key={label}
                      className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                      <div className="text-xl font-bold text-slate-600">—</div>
                      <div className="mt-1 text-[10px] text-slate-500">
                        {label}
                      </div>
                    </div>
                  ))}
            </div>
          </section>

          <section className="panel p-5">
            <div className="mb-4 flex items-center gap-2">
              <FileCheck2 size={17} className="text-indigo-300" />
              <h2 className="font-semibold text-white">Correction workflow</h2>
            </div>
            {[
              "Upload file",
              "Inspect data quality",
              "Apply corrections",
              "Review & download",
            ].map((step, index) => {
              const done =
                (index === 0 && Boolean(file)) ||
                (index === 1 && Boolean(result)) ||
                (index === 2 && Boolean(result)) ||
                (index === 3 && Boolean(result));
              return (
                <div
                  key={step}
                  className="flex items-center gap-3 border-b border-slate-800 py-3 last:border-0">
                  <div className={cx("pipeline-step", done && "pipeline-done")}>
                    {done ? <Check size={13} /> : index + 1}
                  </div>
                  <div className="flex-1 text-xs text-slate-300">{step}</div>
                  <span className="text-[10px] text-slate-600">
                    {done ? "Complete" : "Pending"}
                  </span>
                </div>
              );
            })}
          </section>

          {result && (
            <section className="panel p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-white">
                    Corrections ready
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {result.filename}
                  </p>
                </div>
                <button
                  className="secondary-button flex items-center gap-2"
                  onClick={() =>
                    downloadCorrectedCsv(result.filename, result.corrected_csv)
                  }>
                  <Download size={14} /> Download CSV
                </button>
              </div>

              {result.changes.length > 0 && (
                <div className="mt-4 space-y-2">
                  {result.changes.map((change, index) => (
                    <div
                      key={index}
                      className="rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs text-slate-400">
                      {Object.entries(change)
                        .map(([key, value]) => `${key}: ${value}`)
                        .join(" · ")}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <div className="rounded-xl border border-indigo-400/15 bg-indigo-400/5 p-4">
            <div className="flex gap-2">
              <Sparkles size={16} className="shrink-0 text-indigo-300" />
              <p className="text-xs leading-5 text-slate-300">
                Tip: correct missing values, whitespace, and duplicates before
                training a model.
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
