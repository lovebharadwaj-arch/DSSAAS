import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

export type SqlChartType = "bar" | "line" | "area" | "pie";

export type SqlChartRendererProps = {
  rows: Record<string, unknown>[];
  chartType: SqlChartType;
  xAxis: string;
  yAxis: string;
  loading?: boolean;
};

const CHART_COLORS = [
  "#6366f1",
  "#06b6d4",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
];

const toNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);

    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return null;
};

export default function SqlChartRenderer({
  rows,
  chartType,
  xAxis,
  yAxis,
  loading = false,
}: SqlChartRendererProps) {
  if (loading) {
    return (
      <div className="flex h-80 items-center justify-center text-sm text-slate-400">
        Preparing chart...
      </div>
    );
  }

  if (!rows.length) {
    return (
      <div className="flex h-80 items-center justify-center text-sm text-slate-400">
        Execute a query to generate a chart.
      </div>
    );
  }

  if (!xAxis || !yAxis) {
    return (
      <div className="flex h-80 items-center justify-center text-sm text-slate-400">
        Select both X-axis and Y-axis columns.
      </div>
    );
  }

  const chartData = rows
    .map((row) => ({
      ...row,
      [yAxis]: toNumber(row[yAxis]),
      [xAxis]: row[xAxis] == null ? "NULL" : String(row[xAxis]),
    }))
    .filter((row) => row[yAxis] !== null);

  if (!chartData.length) {
    return (
      <div className="flex h-80 items-center justify-center text-sm text-slate-400">
        The selected Y-axis column has no valid numeric values.
      </div>
    );
  }

  return (
    <div className="h-80 w-full rounded-xl border border-slate-700 bg-slate-950/50 p-4">
      <ResponsiveContainer width="100%" height="100%">
        {chartType === "bar" ? (
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey={xAxis} stroke="#94a3b8" />
            <YAxis stroke="#94a3b8" />
            <Tooltip />
            <Legend />
            <Bar dataKey={yAxis} fill={CHART_COLORS[0]} radius={[5, 5, 0, 0]} />
          </BarChart>
        ) : chartType === "line" ? (
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey={xAxis} stroke="#94a3b8" />
            <YAxis stroke="#94a3b8" />
            <Tooltip />
            <Legend />
            <Line
              type="monotone"
              dataKey={yAxis}
              stroke={CHART_COLORS[1]}
              strokeWidth={3}
              dot={{ r: 4 }}
            />
          </LineChart>
        ) : chartType === "area" ? (
          <AreaChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey={xAxis} stroke="#94a3b8" />
            <YAxis stroke="#94a3b8" />
            <Tooltip />
            <Legend />
            <Area
              type="monotone"
              dataKey={yAxis}
              stroke={CHART_COLORS[2]}
              fill={CHART_COLORS[2]}
              fillOpacity={0.25}
            />
          </AreaChart>
        ) : (
          <PieChart>
            <Pie
              data={chartData}
              dataKey={yAxis}
              nameKey={xAxis}
              cx="50%"
              cy="50%"
              outerRadius={105}
              label>
              {chartData.map((_, index) => (
                <Cell
                  key={`slice-${index}`}
                  fill={CHART_COLORS[index % CHART_COLORS.length]}
                />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
