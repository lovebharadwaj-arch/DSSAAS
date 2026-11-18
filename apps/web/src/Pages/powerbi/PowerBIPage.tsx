import {
  BarChart3,
  Download,
  FileJson,
  Filter,
  RefreshCw,
  Upload,
} from "lucide-react";
import { useMemo, useState } from "react";
import PageHeader from "../../component/dashboard/PageHeader";
import {
  powerBIService,
  type PowerBIColumn,
} from "../../service/powerBIService";

const sampleRows = [
  { Region: "North", Revenue: 120000, Orders: 42, Month: "Jan" },
  { Region: "South", Revenue: 98000, Orders: 35, Month: "Jan" },
  { Region: "East", Revenue: 143000, Orders: 51, Month: "Feb" },
  { Region: "West", Revenue: 176000, Orders: 64, Month: "Feb" },
];

function parseCSV(text: string): Record<string, unknown>[] {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2)
    throw new Error("CSV must contain a header and at least one row.");
  const headers = lines[0].split(",").map((value) => value.trim());
  return lines.slice(1).map((line) => {
    const values = line.split(",");
    return Object.fromEntries(
      headers.map((header, index) => {
        const value = values[index]?.trim() ?? "";
        const number = Number(value);
        return [
          header,
          value !== "" && Number.isFinite(number) ? number : value,
        ];
      }),
    );
  });
}

export default function PowerBIPage() {
  const [rows, setRows] = useState<Record<string, unknown>[]>(sampleRows);
  const [columns, setColumns] = useState<PowerBIColumn[]>([]);
  const [profile, setProfile] = useState<Record<string, any>>({});
  const [analysis, setAnalysis] = useState<Record<string, unknown>[]>([]);
  const [groupBy, setGroupBy] = useState("");
  const [aggregateColumn, setAggregateColumn] = useState("");
  const [aggregate, setAggregate] = useState("sum");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const columnNames = useMemo(
    () => (rows[0] ? Object.keys(rows[0]) : []),
    [rows],
  );

  async function inspect(nextRows = rows) {
    setBusy(true);
    setError(null);
    try {
      const [inspection, statistics] = await Promise.all([
        powerBIService.inspect(nextRows),
        powerBIService.profile(nextRows),
      ]);
      setColumns(inspection.columns);
      setProfile(statistics.columns);
      setAnalysis(nextRows);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to inspect dataset",
      );
    } finally {
      setBusy(false);
    }
  }

  async function runAnalysis() {
    setBusy(true);
    setError(null);
    try {
      const result = await powerBIService.analyze({
        rows,
        group_by: groupBy ? [groupBy] : [],
        aggregations: aggregateColumn ? { [aggregateColumn]: aggregate } : {},
        limit: 1000,
      });
      setAnalysis(result.rows);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to analyze dataset",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(file?: File) {
    if (!file) return;
    try {
      const parsed = parseCSV(await file.text());
      setRows(parsed);
      await inspect(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to read CSV");
    }
  }

  async function exportData(format: "csv" | "json" | "powerbi-schema") {
    try {
      await powerBIService.export(rows, "dssa-as-powerbi-dataset", format);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="POWER BI"
        title="Power BI Report Hub"
        subtitle="Inspect, transform, aggregate, profile, and export datasets for Power BI."
        action={busy ? "Processing..." : "Refresh analysis"}
        onAction={() => void inspect()}
      />
      {error && (
        <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="panel h-fit p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Upload size={16} /> Dataset
          </h2>
          <label className="mt-4 flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-slate-700 bg-slate-950/50 px-4 py-7 text-center hover:border-sky-500/50">
            <Upload size={20} className="text-sky-400" />
            <span className="mt-2 text-xs font-medium">Upload CSV</span>
            <span className="mt-1 text-[10px] text-slate-500">Up to 10 MB</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(event) => void handleFile(event.target.files?.[0])}
            />
          </label>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-800 p-3">
              <p className="text-[10px] text-slate-500">Rows</p>
              <p className="mt-1 text-lg font-semibold">{rows.length}</p>
            </div>
            <div className="rounded-lg border border-slate-800 p-3">
              <p className="text-[10px] text-slate-500">Columns</p>
              <p className="mt-1 text-lg font-semibold">{columnNames.length}</p>
            </div>
          </div>
          <button
            onClick={() => void inspect()}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs hover:border-sky-500/40">
            <RefreshCw size={14} /> Inspect dataset
          </button>
        </aside>

        <div className="space-y-5">
          <section className="panel p-5">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="text-[10px] uppercase text-slate-500">
                  Group by
                </label>
                <select
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value)}
                  className="mt-1 h-9 rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs">
                  <option value="">None</option>
                  {columnNames.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] uppercase text-slate-500">
                  Measure
                </label>
                <select
                  value={aggregateColumn}
                  onChange={(e) => setAggregateColumn(e.target.value)}
                  className="mt-1 h-9 rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs">
                  <option value="">None</option>
                  {columnNames.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] uppercase text-slate-500">
                  Operation
                </label>
                <select
                  value={aggregate}
                  onChange={(e) => setAggregate(e.target.value)}
                  className="mt-1 h-9 rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs">
                  <option>sum</option>
                  <option>avg</option>
                  <option>count</option>
                  <option>min</option>
                  <option>max</option>
                </select>
              </div>
              <button
                onClick={() => void runAnalysis()}
                className="h-9 rounded-lg bg-sky-500 px-4 text-xs font-semibold text-slate-950 hover:bg-sky-400">
                <Filter size={13} className="mr-1 inline" /> Apply
              </button>
            </div>
          </section>

          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <BarChart3 size={16} /> Report preview
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {analysis.length} rows
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => void exportData("csv")}
                  className="rounded-lg border border-slate-800 px-3 py-2 text-xs">
                  <Download size={13} className="mr-1 inline" /> CSV
                </button>
                <button
                  onClick={() => void exportData("json")}
                  className="rounded-lg border border-slate-800 px-3 py-2 text-xs">
                  <FileJson size={13} className="mr-1 inline" /> JSON
                </button>
              </div>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/70 text-slate-500">
                  {analysis[0] && (
                    <tr>
                      {Object.keys(analysis[0]).map((name) => (
                        <th key={name} className="px-4 py-3 font-medium">
                          {name}
                        </th>
                      ))}
                    </tr>
                  )}
                </thead>
                <tbody>
                  {analysis.slice(0, 12).map((row, index) => (
                    <tr key={index} className="border-t border-slate-800/70">
                      {Object.keys(row).map((key) => (
                        <td
                          key={key}
                          className="max-w-48 truncate px-4 py-3 text-slate-300">
                          {String(row[key] ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Column inspector</h2>
              <button
                onClick={() => void exportData("powerbi-schema")}
                className="text-xs text-sky-300">
                Export Power BI schema
              </button>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {columns.map((column) => (
                <div
                  key={column.name}
                  className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
                  <div className="flex justify-between">
                    <p className="truncate text-xs font-semibold">
                      {column.name}
                    </p>
                    <span className="text-[10px] text-sky-300">
                      {column.type}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-[10px] text-slate-500">
                    <span>
                      Rows
                      <br />
                      <b className="text-slate-300">{column.non_null_count}</b>
                    </span>
                    <span>
                      Missing
                      <br />
                      <b className="text-slate-300">{column.null_count}</b>
                    </span>
                    <span>
                      Unique
                      <br />
                      <b className="text-slate-300">{column.unique_count}</b>
                    </span>
                  </div>
                  {profile[column.name] && (
                    <div className="mt-3 border-t border-slate-800 pt-3 text-[10px] text-slate-500">
                      Min {String(profile[column.name].min ?? "—")} · Max{" "}
                      {String(profile[column.name].max ?? "—")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
