import {
  Database,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Table2,
} from "lucide-react";
import { useEffect, useState } from "react";
import PageHeader from "../../component/dashboard/PageHeader";

const API_BASE = (
  import.meta.env.VITE_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

type Connection = {
  id: string;
  name: string;
  db_type: string;
  status: string;
  read_only: boolean;
};

export default function SqlAnalyticsWorkspace({
  onBack,
}: {
  onBack: () => void;
}) {
  const organizationId = sessionStorage.getItem("organizationId") ?? "";
  const token =
    sessionStorage.getItem("accessToken") ??
    localStorage.getItem("auth_token") ??
    "";
  const [connections, setConnections] = useState<Connection[]>([]);
  const [connectionId, setConnectionId] = useState("");
  const [sql, setSql] = useState("SELECT * FROM customers LIMIT 100;");
  const [result, setResult] = useState<{
    columns: string[];
    rows: Record<string, unknown>[];
    durationMs: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const request = async (path: string, options: RequestInit = {}) => {
    const response = await fetch(
      `${API_BASE}/organizations/${encodeURIComponent(organizationId)}${path}`,
      {
        ...options,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          ...options.headers,
        },
      },
    );
    const body = await response.json();
    if (!response.ok) throw new Error(body.message || "Request failed");
    return body;
  };

  const loadConnections = async () => {
    try {
      const body = await request("/sql-analytics/connections");
      setConnections(body.data ?? []);
      if (!connectionId && body.data?.length) setConnectionId(body.data[0].id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load connections");
    }
  };

  useEffect(() => {
    if (organizationId) void loadConnections();
  }, [organizationId]);

  const execute = async () => {
    if (!connectionId) {
      setError("Select a database connection first.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const body = await request(
        `/sql-analytics/connections/${encodeURIComponent(connectionId)}/execute`,
        { method: "POST", body: JSON.stringify({ sql }) },
      );
      setResult(body.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Query failed");
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const testConnection = async () => {
    if (!connectionId) return;
    setLoading(true);
    setError("");
    try {
      await request(
        `/sql-analytics/connections/${encodeURIComponent(connectionId)}/test`,
        { method: "POST" },
      );
      await loadConnections();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection test failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="DATA ANALYTICS"
        title="SQL Analytics"
        subtitle="Query, explore, visualize, and optimize your databases."
        action="Back to AI Services"
        onAction={onBack}
      />
      <div className="grid gap-5 xl:grid-cols-[250px_1fr]">
        <aside className="panel p-4">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-sm font-semibold text-white">Connections</div>
            <button className="icon-button" title="Refresh">
              <RefreshCw size={15} onClick={() => void loadConnections()} />
            </button>
          </div>
          <div className="space-y-2">
            {connections.map((item) => (
              <button
                key={item.id}
                onClick={() => setConnectionId(item.id)}
                className={`w-full rounded-xl border p-3 text-left ${connectionId === item.id ? "border-indigo-400/50 bg-indigo-400/10" : "border-slate-800 bg-slate-900/40"}`}>
                <div className="flex items-center gap-2">
                  <Database size={15} className="text-indigo-300" />
                  <span className="truncate text-xs font-semibold text-white">
                    {item.name}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
                  <span>{item.db_type}</span>
                  <span
                    className={
                      item.status === "connected"
                        ? "text-emerald-300"
                        : "text-amber-300"
                    }>
                    {item.status}
                  </span>
                </div>
              </button>
            ))}
            {!connections.length && (
              <p className="text-xs leading-5 text-slate-500">
                No connections yet. Create one from the API or Connections
                manager.
              </p>
            )}
          </div>
          <button className="secondary-button mt-4 w-full justify-center">
            <Plus size={14} /> New connection
          </button>
        </aside>

        <main className="min-w-0 space-y-5">
          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Table2 size={15} /> Query editor
              </div>
              <div className="flex gap-2">
                <button className="icon-button" title="Format">
                  <Sparkles size={15} />
                </button>
                <button className="icon-button" title="Save">
                  <Save size={15} />
                </button>
              </div>
            </div>
            <textarea
              value={sql}
              onChange={(event) => setSql(event.target.value)}
              className="min-h-52 w-full resize-y border-0 bg-slate-950/70 p-4 font-mono text-sm leading-6 text-slate-200 outline-none"
              spellCheck={false}
            />
            <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3">
              <span className="text-[10px] text-slate-500">
                SELECT, CTE, JOIN, GROUP BY and window queries supported
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => void testConnection()}
                  className="secondary-button"
                  disabled={loading}>
                  Test connection
                </button>
                <button
                  onClick={() => void execute()}
                  className="primary-button"
                  disabled={loading}>
                  <Play size={14} /> {loading ? "Running…" : "Run query"}
                </button>
              </div>
            </div>
          </section>

          {error && (
            <div className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="text-sm font-semibold text-white">Results</div>
              {result && (
                <span className="text-[10px] text-slate-500">
                  {result.rows.length} rows · {result.durationMs} ms
                </span>
              )}
            </div>
            <div className="overflow-auto">
              {result ? (
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="bg-slate-900/80 text-slate-400">
                    {result.columns.map((column) => (
                      <th
                        key={column}
                        className="border-b border-slate-800 px-4 py-3">
                        {column}
                      </th>
                    ))}
                  </thead>
                  <tbody>
                    {result.rows.map((row, index) => (
                      <tr key={index} className="border-b border-slate-800/70">
                        {result.columns.map((column) => (
                          <td
                            key={column}
                            className="max-w-[280px] truncate px-4 py-3 text-slate-300">
                            {String(row[column] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="p-10 text-center text-xs text-slate-500">
                  Run a query to view tabular results.
                </div>
              )}
            </div>
          </section>
        </main>
      </div>
    </>
  );
}
