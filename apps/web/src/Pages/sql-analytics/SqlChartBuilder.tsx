import { AreaChart, BarChart3, LineChart, PieChart } from "lucide-react";
import { useMemo, useState } from "react";

import SqlChartRenderer, { type SqlChartType } from "./SqlChartRenderer";

type SqlChartBuilderProps = {
  rows: Record<string, unknown>[];
  loading?: boolean;
};

const isNumeric = (value: unknown): boolean => {
  if (typeof value === "number") {
    return Number.isFinite(value);
  }

  if (typeof value === "string" && value.trim() !== "") {
    return Number.isFinite(Number(value));
  }

  return false;
};

const chartOptions: {
  value: SqlChartType;
  label: string;
  icon: typeof BarChart3;
}[] = [
  { value: "bar", label: "Bar", icon: BarChart3 },
  { value: "line", label: "Line", icon: LineChart },
  { value: "area", label: "Area", icon: AreaChart },
  { value: "pie", label: "Pie", icon: PieChart },
];

export default function SqlChartBuilder({
  rows,
  loading = false,
}: SqlChartBuilderProps) {
  const columns = useMemo(
    () => (rows.length ? Object.keys(rows[0]) : []),
    [rows],
  );

  const numericColumns = useMemo(
    () =>
      columns.filter((column) => {
        const values = rows
          .map((row) => row[column])
          .filter((value) => value !== null && value !== undefined);

        return values.length > 0 && values.every(isNumeric);
      }),
    [columns, rows],
  );

  const categoricalColumns = useMemo(
    () => columns.filter((column) => !numericColumns.includes(column)),
    [columns, numericColumns],
  );

  const [chartType, setChartType] = useState<SqlChartType>("bar");
  const [xAxis, setXAxis] = useState("");
  const [yAxis, setYAxis] = useState("");

  const selectedXAxis = xAxis || categoricalColumns[0] || columns[0] || "";
  const selectedYAxis = yAxis || numericColumns[0] || "";

  return (
    <section className="rounded-xl border border-slate-700 bg-slate-900 p-5">
      <div className="mb-5">
        <h2 className="text-sm font-semibold text-white">Data Visualization</h2>
        <p className="mt-1 text-xs text-slate-400">
          Configure a chart using your SQL result columns.
        </p>
      </div>

      {rows.length > 0 && (
        <div className="mb-5 grid gap-4 md:grid-cols-3">
          <label className="text-xs text-slate-400">
            Chart type
            <select
              value={chartType}
              onChange={(event) =>
                setChartType(event.target.value as SqlChartType)
              }
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white">
              {chartOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs text-slate-400">
            X-axis
            <select
              value={selectedXAxis}
              onChange={(event) => setXAxis(event.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white">
              {columns.map((column) => (
                <option key={column} value={column}>
                  {column}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs text-slate-400">
            Y-axis
            <select
              value={selectedYAxis}
              onChange={(event) => setYAxis(event.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white">
              {numericColumns.map((column) => (
                <option key={column} value={column}>
                  {column}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="mb-5 flex flex-wrap gap-2">
        {chartOptions.map((option) => {
          const Icon = option.icon;

          return (
            <button
              key={option.value}
              type="button"
              onClick={() => setChartType(option.value)}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                chartType === option.value
                  ? "border-indigo-500 bg-indigo-500/15 text-indigo-300"
                  : "border-slate-700 text-slate-400 hover:bg-slate-800"
              }`}>
              <Icon size={15} />
              {option.label}
            </button>
          );
        })}
      </div>

      {numericColumns.length === 0 && rows.length > 0 ? (
        <div className="flex h-64 items-center justify-center text-sm text-slate-400">
          No numeric columns found. Choose a SQL result containing numeric
          values.
        </div>
      ) : (
        <SqlChartRenderer
          rows={rows}
          chartType={chartType}
          xAxis={selectedXAxis}
          yAxis={selectedYAxis}
          loading={loading}
        />
      )}
    </section>
  );
}
