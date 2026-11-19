import {
  BarChart3,
  Database,
  Filter,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import PageHeader from "../../component/dashboard/PageHeader";
import {
  listDatasets,
  listDatasetVersions,
  previewDataset,
  profileDataset,
  type DatasetRecord,
  type DatasetVersion,
} from "../../service/datasetService";
import type { DatasetProfile } from "../../types";

export default function DataAnalyticsPage() {
  const organizationId = sessionStorage.getItem("organizationId") ?? "";
  const token =
    sessionStorage.getItem("accessToken") ??
    localStorage.getItem("auth_token") ??
    "";
  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [versions, setVersions] = useState<DatasetVersion[]>([]);
  const [datasetId, setDatasetId] = useState("");
  const [versionId, setVersionId] = useState("");
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [previewRows, setPreviewRows] = useState<Record<string, unknown>[]>([]);
  const [selectedColumn, setSelectedColumn] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!organizationId || !token) return;
    void listDatasets(token, organizationId)
      .then((items) => {
        setDatasets(items.filter((item) => item.status !== "deleted"));
        setDatasetId((current) => current || items[0]?.id || "");
      })
      .catch(() => setDatasets([]));
  }, [organizationId, token]);

  useEffect(() => {
    setVersions([]);
    setVersionId("");
    if (!datasetId) return;
    void listDatasetVersions(token, organizationId, datasetId)
      .then(setVersions)
      .catch(() => setVersions([]));
  }, [datasetId, organizationId, token]);

  const selectedColumnProfile = useMemo(
    () =>
      profile?.columns.find((column) => column.name === selectedColumn) ??
      profile?.columns[0] ??
      null,
    [profile, selectedColumn],
  );

  const missingChart = useMemo(
    () =>
      profile?.columns.map((column) => ({
        name: column.name,
        missing: column.missingCount,
      })) ?? [],
    [profile],
  );

  const numericChart = useMemo(() => {
    const statistics = selectedColumnProfile?.statistics ?? {};
    return ["min", "mean", "median", "q1", "q3", "max"].flatMap((key) => {
      const value = statistics[key];
      return typeof value === "number"
        ? [{ name: key.toUpperCase(), value }]
        : [];
    });
  }, [selectedColumnProfile]);

  async function analyze() {
    if (!datasetId) {
      setError("Select a dataset first.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [dataProfile, preview] = await Promise.all([
        profileDataset(
          token,
          organizationId,
          datasetId,
          versionId || undefined,
        ),
        previewDataset(token, organizationId, datasetId, 50),
      ]);
      setProfile(dataProfile);
      setPreviewRows(preview.rows as unknown as Record<string, unknown>[]);
      setSelectedColumn(
        (current) => current || dataProfile.columns[0]?.name || "",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to analyze the dataset.",
      );
    } finally {
      setLoading(false);
    }
  }

  function exportReport() {
    if (!profile) return;
    const payload = JSON.stringify(
      {
        datasetId,
        versionId: versionId || "original",
        profile,
        insights: buildInsights(profile),
      },
      null,
      2,
    );
    const url = URL.createObjectURL(
      new Blob([payload], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `analytics-report-${datasetId}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const insights = profile ? buildInsights(profile) : [];

  return (
    <>
      <PageHeader
        eyebrow="DATA EXPLORATION"
        title="Data Analytics"
        subtitle="Explore original and cleaned datasets, understand distributions, and export insights."
        action="Export report"
        onAction={exportReport}
      />

      <section className="panel mb-5 p-5 sm:p-6">
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
          <label className="text-xs font-medium text-slate-400">
            Dataset
            <select
              value={datasetId}
              onChange={(event) => {
                setDatasetId(event.target.value);
                setProfile(null);
                setPreviewRows([]);
              }}
              className="dark-select mt-2 w-full">
              <option value="">Select dataset</option>
              {datasets.map((dataset) => (
                <option key={dataset.id} value={dataset.id}>
                  {dataset.original_filename ?? dataset.name ?? dataset.id}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-400">
            Dataset version
            <select
              value={versionId}
              onChange={(event) => {
                setVersionId(event.target.value);
                setProfile(null);
              }}
              className="dark-select mt-2 w-full">
              <option value="">Original dataset</option>
              {versions.map((version) => (
                <option key={version.id} value={version.id}>
                  Cleaned version v{version.version_number}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!datasetId || loading}
            onClick={() => void analyze()}
            className="primary-button h-[42px]">
            <BarChart3 size={15} />
            {loading ? "Analyzing…" : "Run analysis"}
          </button>
        </div>
      </section>

      {error && (
        <div className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      {profile ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric
              label="Rows"
              value={profile.rowCount}
              tone="text-sky-300"
              icon={Database}
            />
            <Metric
              label="Columns"
              value={profile.columnCount}
              tone="text-violet-300"
              icon={Filter}
            />
            <Metric
              label="Duplicate rows"
              value={profile.duplicateCount}
              tone="text-amber-300"
              icon={TrendingUp}
            />
            <Metric
              label="Missing cells"
              value={profile.columns.reduce(
                (sum, column) => sum + column.missingCount,
                0,
              )}
              tone="text-pink-300"
              icon={Sparkles}
            />
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[1.3fr_.7fr]">
            <section className="panel p-5 sm:p-6">
              <h2 className="font-semibold text-white">
                Missing values by column
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Quality distribution across the selected data source.
              </p>
              <div className="mt-5 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={missingChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#64748b", fontSize: 10 }}
                    />
                    <YAxis tick={{ fill: "#64748b", fontSize: 10 }} />
                    <Tooltip />
                    <Bar
                      dataKey="missing"
                      fill="#818cf8"
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="panel p-5 sm:p-6">
              <h2 className="font-semibold text-white">Column distribution</h2>
              <select
                value={selectedColumnProfile?.name ?? ""}
                onChange={(event) => setSelectedColumn(event.target.value)}
                className="dark-select mt-4 w-full">
                {profile.columns.map((column) => (
                  <option key={column.name} value={column.name}>
                    {column.name}
                  </option>
                ))}
              </select>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <SmallMetric
                  label="Data type"
                  value={selectedColumnProfile?.dataType ?? "—"}
                />
                <SmallMetric
                  label="Unique values"
                  value={selectedColumnProfile?.uniqueCount ?? 0}
                />
              </div>
              {numericChart.length > 0 ? (
                <div className="mt-4 h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={numericChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: "#64748b", fontSize: 9 }}
                      />
                      <YAxis tick={{ fill: "#64748b", fontSize: 9 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="value"
                        stroke="#38bdf8"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-slate-800 p-5 text-center text-xs text-slate-500">
                  Select a numeric column for descriptive statistics.
                </div>
              )}
            </section>
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[.7fr_1.3fr]">
            <section className="panel p-5 sm:p-6">
              <h2 className="font-semibold text-white">Automated insights</h2>
              <div className="mt-4 space-y-3">
                {insights.map((insight, index) => (
                  <div
                    key={index}
                    className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-xs leading-5 text-slate-300">
                    {insight}
                  </div>
                ))}
              </div>
            </section>
            <section className="panel p-5 sm:p-6">
              <h2 className="font-semibold text-white">Dataset preview</h2>
              <p className="mt-1 text-xs text-slate-500">
                First 50 rows from the selected source.
              </p>
              <div className="mt-4 overflow-auto rounded-xl border border-slate-800">
                <table className="min-w-[700px] text-left text-xs">
                  <thead className="bg-slate-900">
                    <tr>
                      {profile.columns.slice(0, 8).map((column) => (
                        <th
                          key={column.name}
                          className="px-3 py-2 text-slate-400">
                          {column.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.slice(0, 12).map((row, index) => (
                      <tr key={index} className="border-t border-slate-800">
                        {profile.columns.slice(0, 8).map((column) => (
                          <td
                            key={column.name}
                            className="px-3 py-2 text-slate-500">
                            {String(row[column.name] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      ) : (
        <div className="panel flex min-h-80 flex-col items-center justify-center p-8 text-center">
          <div className="rounded-xl bg-indigo-500/10 p-4 text-indigo-300">
            <Database size={24} />
          </div>
          <h2 className="mt-4 font-semibold text-white">Ready to explore</h2>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Select the original dataset or a cleaned version, then run the
            analysis.
          </p>
        </div>
      )}
    </>
  );
}

function buildInsights(profile: DatasetProfile) {
  const insights: string[] = [];
  const missing = profile.columns
    .filter((column) => column.missingCount > 0)
    .sort((a, b) => b.missingCount - a.missingCount);
  if (missing.length)
    insights.push(
      `${missing[0].name} has the highest missing-value count (${missing[0].missingCount}).`,
    );
  else insights.push("No missing values were detected.");
  if (profile.duplicateCount)
    insights.push(
      `${profile.duplicateCount} duplicate rows may affect aggregates and distributions.`,
    );
  else insights.push("No duplicate rows were detected.");
  const numeric = profile.columns.filter((column) =>
    /number|numeric|integer|float|double/i.test(column.dataType),
  );
  if (numeric.length)
    insights.push(
      `${numeric.length} numeric columns are suitable for descriptive statistics, correlation, and trend analysis.`,
    );
  else insights.push("No strongly typed numeric columns were detected.");
  return insights;
}

function Metric({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string;
  value: number;
  tone: string;
  icon: typeof Database;
}) {
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between">
        <Icon size={17} className={tone} />
        <div className={`text-2xl font-bold ${tone}`}>
          {value.toLocaleString()}
        </div>
      </div>
      <div className="mt-2 text-[10px] text-slate-500">{label}</div>
    </div>
  );
}

function SmallMetric({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
      <div className="truncate text-sm font-semibold text-white">{value}</div>
      <div className="mt-1 text-[10px] text-slate-500">{label}</div>
    </div>
  );
}
