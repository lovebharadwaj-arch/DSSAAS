import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  listDatasets,
  previewDataset,
  type DatasetRecord,
} from "../../service/datasetService";
import {
  biDashboardService,
  powerBIService,
  type BiDashboard,
  type PowerBIColumn,
} from "../../service/powerBIService";

const colors = ["#38bdf8", "#818cf8", "#34d399", "#fbbf24", "#f472b6"];

type ChartType = "bar" | "line" | "pie" | "scatter";

export default function PowerBIWorkspace() {
  const token =
    sessionStorage.getItem("accessToken") ??
    localStorage.getItem("auth_token") ??
    "";
  const organizationId = sessionStorage.getItem("organizationId") ?? "";
  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [datasetId, setDatasetId] = useState("");
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [columns, setColumns] = useState<PowerBIColumn[]>([]);
  const [category, setCategory] = useState("");
  const [value, setValue] = useState("");
  const [chartType, setChartType] = useState<ChartType>("bar");
  const [chartData, setChartData] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dashboardName, setDashboardName] = useState("Untitled BI Report");
  const [savedDashboardId, setSavedDashboardId] = useState<string | null>(null);
  const [savedDashboards, setSavedDashboards] = useState<BiDashboard[]>([]);

  useEffect(() => {
    if (!token || !organizationId) return;
    void listDatasets(token, organizationId)
      .then(setDatasets)
      .catch((e) => setError(e.message));
    void loadSavedDashboards();
  }, [token, organizationId]);

  const columnNames = useMemo(
    () => columns.map((column) => column.name),
    [columns],
  );

  async function selectDataset(id: string) {
    if (!id) return;
    setLoading(true);
    setError("");
    setDatasetId(id);
    try {
      const preview = await previewDataset(token, organizationId, id, 100);
      const nextRows = preview.rows;
      setRows(nextRows);
      const [inspection, visual] = await Promise.all([
        powerBIService.inspect(nextRows),
        nextRows.length
          ? powerBIService.profile(nextRows)
          : Promise.resolve({ columns: {} }),
      ]);
      setColumns(inspection.columns);
      if (inspection.columns.length) {
        const categoryColumn =
          inspection.columns.find((column) => column.type !== "number")?.name ??
          inspection.columns[0].name;
        const valueColumn = inspection.columns.find(
          (column) => column.type === "number",
        )?.name;
        setCategory(categoryColumn);
        if (valueColumn) setValue(valueColumn);
      }
      void visual;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load dataset");
    } finally {
      setLoading(false);
    }
  }

  async function buildChart() {
    if (!rows.length || !category || !value) return;
    setLoading(true);
    setError("");
    try {
      const result = await powerBIService.visual({
        rows,
        category,
        value,
        chart_type: chartType,
        limit: 100,
      });
      setChartData(result.data as Record<string, unknown>[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to build visual");
    } finally {
      setLoading(false);
    }
  }

  async function saveDashboard(publish = false) {
    if (!organizationId || !token) {
      setError("Select an organization and sign in before saving.");
      return;
    }
    setLoading(true);
    setError("");
    const config = {
      datasetId,
      visual: { chartType, category, value, data: chartData },
      layout: { x: 0, y: 0, width: 12, height: 6 },
    };
    try {
      if (savedDashboardId) {
        await biDashboardService.update(
          organizationId,
          token,
          savedDashboardId,
          {
            name: dashboardName,
            description: "DSSAAS Power BI report",
            datasetId: datasetId || null,
            config,
            status: publish ? "published" : "draft",
          },
        );
      } else {
        const result = await biDashboardService.create(organizationId, token, {
          name: dashboardName,
          description: "DSSAAS Power BI report",
          datasetId: datasetId || null,
          config,
          status: publish ? "published" : "draft",
        });
        setSavedDashboardId(result.data.id);
      }

      await loadSavedDashboards();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save dashboard");
    } finally {
      setLoading(false);
    }
  }

  async function loadSavedDashboards() {
    if (!token || !organizationId) return;

    try {
      const result = await biDashboardService.list(organizationId, token);
      setSavedDashboards(result.data ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load saved reports.",
      );
    }
  }

  async function openDashboard(dashboard: BiDashboard) {
    setSavedDashboardId(dashboard.id);
    setDashboardName(dashboard.name);

    const config = dashboard.config as {
      datasetId?: string;
      visual?: {
        chartType?: ChartType;
        category?: string;
        value?: string;
        data?: Record<string, unknown>[];
      };
    };

    const visual = config.visual;
    if (visual?.chartType) setChartType(visual.chartType);
    if (visual?.category) setCategory(visual.category);
    if (visual?.value) setValue(visual.value);
    if (Array.isArray(visual?.data)) setChartData(visual.data);

    if (config.datasetId) {
      setDatasetId(config.datasetId);
      await selectDataset(config.datasetId);
    }
  }

  const numericChartData = chartData.map((item) => ({
    name: item.label,
    value: Number(item.value ?? 0),
    x: Number(item.x ?? 0),
    y: Number(item.y ?? 0),
  }));

  return (
    <div className="space-y-5">
      <div className="panel flex flex-wrap items-end gap-3 p-4">
        <label className="text-xs text-slate-400">
          Dataset
          <select
            className="mt-1 block min-w-64 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            value={datasetId}
            onChange={(e) => void selectDataset(e.target.value)}>
            <option value="">Select a dataset</option>
            {datasets.map((dataset) => (
              <option key={dataset.id} value={dataset.id}>
                {dataset.name ?? dataset.original_filename}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-400">
          Category
          <select
            className="mt-1 block rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            value={category}
            onChange={(e) => setCategory(e.target.value)}>
            <option value="">Select field</option>
            {columnNames.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-400">
          Measure
          <select
            className="mt-1 block rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            value={value}
            onChange={(e) => setValue(e.target.value)}>
            <option value="">Select field</option>
            {columnNames.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-400">
          Visual
          <select
            className="mt-1 block rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            value={chartType}
            onChange={(e) => setChartType(e.target.value as ChartType)}>
            <option value="bar">Bar</option>
            <option value="line">Line</option>
            <option value="pie">Pie</option>
            <option value="scatter">Scatter</option>
          </select>
        </label>
        <button
          disabled={loading}
          onClick={() => void buildChart()}
          className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950">
          Build visual
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section className="panel min-h-[420px] p-5">
          <h2 className="text-sm font-semibold">Report canvas</h2>
          {chartData.length ? (
            <div className="mt-5 h-[360px]">
              <ResponsiveContainer width="100%" height="100%">
                {chartType === "bar" ? (
                  <BarChart data={numericChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="value" fill="#38bdf8" />
                  </BarChart>
                ) : chartType === "line" ? (
                  <LineChart data={numericChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line dataKey="value" stroke="#38bdf8" />
                  </LineChart>
                ) : chartType === "pie" ? (
                  <PieChart>
                    <Tooltip />
                    <Pie
                      data={numericChartData}
                      dataKey="value"
                      nameKey="name"
                      label>
                      {numericChartData.map((_, i) => (
                        <Cell key={i} fill={colors[i % colors.length]} />
                      ))}
                    </Pie>
                  </PieChart>
                ) : (
                  <ScatterChart>
                    <CartesianGrid />
                    <XAxis dataKey="x" name={category} />
                    <YAxis dataKey="y" name={value} />
                    <Tooltip />
                    <Scatter data={numericChartData} fill="#38bdf8" />
                  </ScatterChart>
                )}
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-[350px] items-center justify-center text-sm text-slate-500">
              Select real dataset fields and build a visual.
            </div>
          )}
        </section>

        <aside className="panel h-fit p-4 space-y-4">
          <h2 className="text-sm font-semibold">Report</h2>
          <input
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            value={dashboardName}
            onChange={(e) => setDashboardName(e.target.value)}
          />
          <button
            onClick={() => void saveDashboard(false)}
            disabled={loading}
            className="w-full rounded-lg border border-slate-700 px-3 py-2 text-xs">
            Save report
          </button>
          <button
            onClick={() => void saveDashboard(true)}
            disabled={loading}
            className="w-full rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950">
            Publish report
          </button>
          <div className="border-t border-slate-700 pt-4 text-xs">
            Saved reports
          </div>
          <div className="flex flex-col gap-2">
            {savedDashboards.length ? (
              savedDashboards.map((dashboard) => (
                <button
                  key={dashboard.id}
                  onClick={() => void openDashboard(dashboard)}
                  className="rounded-lg bg-slate-800 px-3 py-2 text-left text-sm transition-all hover:bg-slate-700">
                  {dashboard.name}
                </button>
              ))
            ) : (
              <div className="flex h-10 items-center justify-center text-slate-500">
                No saved reports
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
