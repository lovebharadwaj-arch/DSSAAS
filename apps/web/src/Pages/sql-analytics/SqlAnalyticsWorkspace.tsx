import {
  Database,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Table2,
  Trash2,
  X,
} from "lucide-react";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import PageHeader from "../../component/dashboard/PageHeader";
import SqlChartBuilder from "./SqlChartBuilder";

const API_BASE = (
  import.meta.env.VITE_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

type DbType = "postgresql" | "mysql" | "sqlite" | "sqlserver";

type Connection = {
  id: string;
  name: string;
  db_type: DbType;
  host: string | null;
  port: number | null;
  database_name: string | null;
  username: string | null;
  ssl_enabled: boolean;
  read_only: boolean;
  status: string;
};

type QueryResult = {
  columns: string[];
  rows: Record<string, unknown>[];
  row_count?: number;
  truncated?: boolean;
  durationMs: number;
};

type ConnectionForm = {
  name: string;
  db_type: DbType;
  host: string;
  port: string;
  database_name: string;
  username: string;
  password: string;
  filename: string;
  ssl_enabled: boolean;
  read_only: boolean;
};

type TableDetails = Record<string, unknown>;

type QueryHistoryItem = {
  id: string;
  query: string;
  status: string;
  created_at: string;
  execution_time_ms?: number;
  error_message?: string;
};

type AggregationOperation = {
  id: string;
  column: string;
  operation: "count" | "sum" | "avg" | "min" | "max";
};

type AggregationResult = {
  rows: Record<string, unknown>[];
  row_count: number;
  aggregations: Record<string, string>;
};

const initialForm: ConnectionForm = {
  name: "",
  db_type: "postgresql",
  host: "localhost",
  port: "5432",
  database_name: "",
  username: "",
  password: "",
  filename: "",
  ssl_enabled: true,
  read_only: true,
};

function extractNames(value: unknown): string[] {
  let items: unknown[] = [];

  if (Array.isArray(value)) {
    items = value;
  } else if (value && typeof value === "object") {
    const data = value as Record<string, unknown>;

    for (const key of ["schemas", "tables", "data", "items"]) {
      if (Array.isArray(data[key])) {
        items = data[key] as unknown[];
        break;
      }
    }
  }

  return items
    .map((item) => {
      if (typeof item === "string") {
        return item;
      }

      if (item && typeof item === "object") {
        const record = item as Record<string, unknown>;
        const name = record.name ?? record.table_name ?? record.schema_name;

        return typeof name === "string" ? name : "";
      }

      return "";
    })
    .filter(Boolean);
}

function normalizeHistory(body: Record<string, unknown>): QueryHistoryItem[] {
  const data = body.data ?? body.history ?? body;
  const items = Array.isArray(data) ? data : [];

  return items.map((item: unknown, index: number) => {
    const record =
      item && typeof item === "object" ? (item as Record<string, unknown>) : {};

    return {
      id: String(record.id ?? index),
      query: String(record.query ?? record.sql ?? ""),
      status: String(record.status ?? "unknown"),
      created_at: String(
        record.created_at ?? record.executed_at ?? record.createdAt ?? "",
      ),
      execution_time_ms:
        typeof record.execution_time_ms === "number"
          ? record.execution_time_ms
          : undefined,
      error_message:
        typeof record.error_message === "string"
          ? record.error_message
          : undefined,
    };
  });
}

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

  // --------------------------------------------------
  // Main state
  // --------------------------------------------------

  const [connections, setConnections] = useState<Connection[]>([]);
  const [connectionId, setConnectionId] = useState("");

  const [sql, setSql] = useState("SELECT * FROM customers LIMIT 100;");

  const [result, setResult] = useState<QueryResult | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [loading, setLoading] = useState(false);
  const [showConnectionForm, setShowConnectionForm] = useState(false);

  const [form, setForm] = useState<ConnectionForm>(initialForm);

  // --------------------------------------------------
  // Database Explorer state
  // --------------------------------------------------

  const [schemas, setSchemas] = useState<string[]>([]);
  const [tables, setTables] = useState<string[]>([]);

  const [selectedSchema, setSelectedSchema] = useState("public");
  const [selectedTable, setSelectedTable] = useState("");

  const [tableDetails, setTableDetails] = useState<TableDetails | null>(null);

  const [tableProfile, setTableProfile] = useState<Record<
    string,
    unknown
  > | null>(null);

  const [explorerLoading, setExplorerLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);

  // --------------------------------------------------
  // Aggregation state
  // --------------------------------------------------

  const [groupByInput, setGroupByInput] = useState("");
  const [aggregateLimit, setAggregateLimit] = useState(1000);

  const [aggregationOperations, setAggregationOperations] = useState<
    AggregationOperation[]
  >([
    {
      id: "aggregation-1",
      column: "*",
      operation: "count",
    },
  ]);

  const [aggregationResult, setAggregationResult] =
    useState<AggregationResult | null>(null);

  const [aggregationLoading, setAggregationLoading] = useState(false);

  // --------------------------------------------------
  // Query history state
  // --------------------------------------------------

  const [queryHistory, setQueryHistory] = useState<QueryHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [activeVisualization, setActiveVisualization] = useState<
    "query" | "aggregation"
  >("query");

  // --------------------------------------------------
  // Selected connection
  // --------------------------------------------------

  const selectedConnection = connections.find(
    (item) => item.id === connectionId,
  );

  // --------------------------------------------------
  // API request helper
  // --------------------------------------------------

  const request = useCallback(
    async (path: string, options: RequestInit = {}) => {
      if (!organizationId) {
        throw new Error("No organization selected.");
      }

      const response = await fetch(
        `${API_BASE}/organizations/${encodeURIComponent(
          organizationId,
        )}/sql${path}`,
        {
          ...options,
          headers: {
            Authorization: `Bearer ${token}`,
            ...(options.body instanceof FormData
              ? {}
              : { "Content-Type": "application/json" }),
            ...options.headers,
          },
        },
      );

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          body.message ||
            body.detail ||
            `Request failed with status ${response.status}`,
        );
      }

      return body;
    },
    [organizationId, token],
  );

  // --------------------------------------------------
  // Load connections
  // --------------------------------------------------

  const loadConnections = useCallback(async () => {
    try {
      setError("");

      const body = await request("/connections");
      const items: Connection[] = Array.isArray(body.data) ? body.data : [];

      setConnections(items);

      setConnectionId((current) => {
        if (current && items.some((item) => item.id === current)) {
          return current;
        }

        return items[0]?.id ?? "";
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load connections.");
    }
  }, [request]);

  useEffect(() => {
    if (organizationId) {
      void loadConnections();
    }
  }, [organizationId, loadConnections]);

  // --------------------------------------------------
  // Database Explorer: Load tables
  // --------------------------------------------------

  const loadTables = useCallback(
    async (schema: string) => {
      if (!connectionId || !schema) {
        setTables([]);
        setSelectedTable("");
        setTableDetails(null);
        setTableProfile(null);
        return;
      }

      setExplorerLoading(true);
      setError("");

      setTables([]);
      setSelectedTable("");
      setTableDetails(null);
      setTableProfile(null);
      setAggregationResult(null);

      try {
        const body = await request(
          `/connections/${encodeURIComponent(
            connectionId,
          )}/tables?schema=${encodeURIComponent(schema)}`,
        );

        setTables(extractNames(body.data));
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Unable to load database tables.",
        );
      } finally {
        setExplorerLoading(false);
      }
    },
    [connectionId, request],
  );

  // --------------------------------------------------
  // Database Explorer: Load schemas
  // --------------------------------------------------

  const loadSchemas = useCallback(async () => {
    if (!connectionId || selectedConnection?.db_type !== "postgresql") {
      setSchemas([]);
      setTables([]);
      setSelectedTable("");
      setTableDetails(null);
      setTableProfile(null);
      return;
    }

    setExplorerLoading(true);
    setError("");

    try {
      const body = await request(
        `/connections/${encodeURIComponent(connectionId)}/schemas`,
      );

      const names = extractNames(body.data);
      const nextSchema = names.includes("public") ? "public" : (names[0] ?? "");

      setSchemas(names);
      setSelectedSchema(nextSchema);

      if (nextSchema) {
        await loadTables(nextSchema);
      } else {
        setTables([]);
        setSelectedTable("");
        setTableDetails(null);
        setTableProfile(null);
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to load database schemas.",
      );
    } finally {
      setExplorerLoading(false);
    }
  }, [connectionId, selectedConnection?.db_type, request, loadTables]);

  // --------------------------------------------------
  // Database Explorer: Load table details
  // --------------------------------------------------

  const loadTableDetails = useCallback(
    async (tableName: string) => {
      if (!connectionId || !tableName) {
        return;
      }

      setExplorerLoading(true);
      setError("");

      setSelectedTable(tableName);
      setTableDetails(null);
      setTableProfile(null);
      setAggregationResult(null);

      try {
        const body = await request(
          `/connections/${encodeURIComponent(
            connectionId,
          )}/tables/${encodeURIComponent(
            tableName,
          )}?schema=${encodeURIComponent(selectedSchema)}`,
        );

        setTableDetails(body.data);
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Unable to load table details.",
        );
      } finally {
        setExplorerLoading(false);
      }
    },
    [connectionId, request, selectedSchema],
  );

  // --------------------------------------------------
  // Table profiling
  // --------------------------------------------------

  const loadTableProfile = useCallback(
    async (tableName: string) => {
      if (!connectionId || !tableName) {
        return;
      }

      setProfileLoading(true);
      setError("");
      setTableProfile(null);

      try {
        const body = await request(
          `/connections/${encodeURIComponent(
            connectionId,
          )}/tables/${encodeURIComponent(
            tableName,
          )}/profile?schema=${encodeURIComponent(selectedSchema)}`,
        );

        setTableProfile(body.data ?? body);
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Unable to profile database table.",
        );
      } finally {
        setProfileLoading(false);
      }
    },
    [connectionId, request, selectedSchema],
  );

  // --------------------------------------------------
  // Refresh explorer when connection changes
  // --------------------------------------------------

  useEffect(() => {
    setSchemas([]);
    setTables([]);
    setSelectedTable("");
    setSelectedSchema("public");
    setTableDetails(null);
    setTableProfile(null);
    setAggregationResult(null);

    if (connectionId) {
      void loadSchemas();
    }
  }, [connectionId, loadSchemas]);

  // --------------------------------------------------
  // Aggregation operation management
  // --------------------------------------------------

  const addAggregationOperation = () => {
    setAggregationOperations((previous) => [
      ...previous,
      {
        id: `aggregation-${Date.now()}-${previous.length}`,
        column: "",
        operation: "sum",
      },
    ]);
  };

  const updateAggregationOperation = (
    id: string,
    field: "column" | "operation",
    value: string,
  ) => {
    setAggregationOperations((previous) =>
      previous.map((item) =>
        item.id === id
          ? {
              ...item,
              [field]: value,
            }
          : item,
      ),
    );
  };

  const removeAggregationOperation = (id: string) => {
    setAggregationOperations((previous) =>
      previous.filter((item) => item.id !== id),
    );
  };

  // --------------------------------------------------
  // Run multiple aggregations
  // --------------------------------------------------
  const runAggregation = useCallback(async () => {
    if (!connectionId || !selectedTable) {
      setError("Select a connection and table first.");
      return;
    }

    const validOperations = aggregationOperations.filter((item) =>
      item.column.trim(),
    );

    if (!validOperations.length) {
      setError("Add at least one valid aggregation.");
      return;
    }

    if (
      validOperations.some(
        (item) => item.column === "*" && item.operation !== "count",
      )
    ) {
      setError("Only COUNT supports the * column.");
      return;
    }

    setAggregationLoading(true);
    setError("");
    setAggregationResult(null);

    try {
      const groupBy = groupByInput
        .split(",")
        .map((column) => column.trim())
        .filter(Boolean);

      const aggregations = Object.fromEntries(
        validOperations.map((item) => [item.column.trim(), item.operation]),
      );

      const body = await request(
        `/connections/${encodeURIComponent(connectionId)}/aggregate`,
        {
          method: "POST",
          body: JSON.stringify({
            table_name: selectedTable,
            schema: selectedSchema,
            group_by: groupBy,
            aggregations,
            limit: aggregateLimit,
          }),
        },
      );

      const data = body.data ?? body;

      setAggregationResult({
        rows: Array.isArray(data.rows) ? data.rows : [],
        row_count: Number(data.row_count ?? 0),
        aggregations: data.aggregations ?? {},
      });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to aggregate table data.",
      );
    } finally {
      setAggregationLoading(false);
    }
  }, [
    connectionId,
    selectedTable,
    selectedSchema,
    groupByInput,
    aggregationOperations,
    aggregateLimit,
    request,
  ]);
  // --------------------------------------------------
  // Query history
  // --------------------------------------------------

  const loadHistory = useCallback(async () => {
    if (!connectionId) {
      setQueryHistory([]);
      return;
    }

    setHistoryLoading(true);

    try {
      const body = await request("/history");
      setQueryHistory(normalizeHistory(body));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to load query history.",
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [connectionId, request]);

  useEffect(() => {
    if (connectionId) {
      void loadHistory();
    } else {
      setQueryHistory([]);
    }
  }, [connectionId, loadHistory]);

  // --------------------------------------------------
  // Connection form updates
  // --------------------------------------------------

  const updateForm = <K extends keyof ConnectionForm>(
    key: K,
    value: ConnectionForm[K],
  ) => {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  };

  // --------------------------------------------------
  // Create connection
  // --------------------------------------------------

  const createConnection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        db_type: form.db_type,
        ssl_enabled: form.ssl_enabled,
        read_only: form.read_only,
      };

      if (form.db_type === "sqlite") {
        payload.filename = form.filename.trim();
      } else {
        payload.host = form.host.trim();
        payload.port = Number(form.port);
        payload.database_name = form.database_name.trim();
        payload.username = form.username.trim();
        payload.password = form.password;
      }

      const body = await request("/connections", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const newConnection = body.data as Connection | undefined;

      setShowConnectionForm(false);
      setForm(initialForm);
      setNotice("SQL connection created successfully.");

      await loadConnections();

      if (newConnection?.id) {
        setConnectionId(newConnection.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create connection.");
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------
  // Test connection
  // --------------------------------------------------

  const testConnection = async () => {
    if (!connectionId) {
      setError("Select a database connection first.");
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const body = await request(
        `/connections/${encodeURIComponent(connectionId)}/test`,
        {
          method: "POST",
        },
      );

      await loadConnections();

      setNotice(
        body.data?.message ||
          (body.data?.analytics_ready === false
            ? "Database connected, but analytics registration needs attention."
            : "Connection test completed successfully."),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection test failed.");
      await loadConnections();
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------
  // Delete connection
  // --------------------------------------------------

  const deleteConnection = async () => {
    if (!connectionId || !selectedConnection) {
      return;
    }

    const confirmed = window.confirm(
      `Delete the connection "${selectedConnection.name}"? This cannot be undone.`,
    );

    if (!confirmed) {
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");

    try {
      await request(`/connections/${encodeURIComponent(connectionId)}`, {
        method: "DELETE",
      });

      setConnectionId("");
      setResult(null);
      setQueryHistory([]);
      setNotice("Connection deleted successfully.");

      await loadConnections();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete connection.");
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------
  // Execute SQL query
  // --------------------------------------------------

  const execute = async () => {
    if (!connectionId) {
      setError("Select a database connection first.");
      return;
    }

    if (!sql.trim()) {
      setError("Enter a SQL query first.");
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");
    setResult(null);

    try {
      const body = await request(
        `/connections/${encodeURIComponent(connectionId)}/execute`,
        {
          method: "POST",
          body: JSON.stringify({
            sql,
          }),
        },
      );

      setResult(body.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Query execution failed.");
    } finally {
      setLoading(false);
      void loadHistory();
    }
  };

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <>
      <PageHeader
        eyebrow="DATA ANALYTICS"
        title="SQL Analytics"
        subtitle="Query, explore, visualize, and optimize your databases."
        action="Back to AI Services"
        onAction={onBack}
      />

      <div className="grid gap-5 xl:grid-cols-[270px_1fr]">
        {/* SIDEBAR: CONNECTIONS */}

        <aside className="panel p-4">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-sm font-semibold text-white">Connections</div>

            <button
              type="button"
              className="icon-button"
              title="Refresh connections"
              onClick={() => void loadConnections()}
              disabled={loading}>
              <RefreshCw size={15} />
            </button>
          </div>

          <div className="space-y-2">
            {connections.map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  setConnectionId(item.id);
                  setResult(null);
                  setError("");
                  setNotice("");
                }}
                className={`w-full rounded-xl border p-3 text-left ${
                  connectionId === item.id
                    ? "border-indigo-400/50 bg-indigo-400/10"
                    : "border-slate-800 bg-slate-900/40"
                }`}>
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
                        : item.status === "failed"
                          ? "text-rose-300"
                          : "text-amber-300"
                    }>
                    {item.status}
                  </span>
                </div>
              </button>
            ))}

            {!connections.length && (
              <p className="text-xs leading-5 text-slate-500">
                No database connections yet. Create your first connection to
                start using SQL Analytics.
              </p>
            )}
          </div>

          <button
            type="button"
            className="secondary-button mt-4 w-full justify-center"
            onClick={() => {
              setError("");
              setNotice("");
              setShowConnectionForm(true);
            }}>
            <Plus size={14} />
            New connection
          </button>

          {selectedConnection && (
            <div className="mt-5 border-t border-slate-800 pt-4">
              <div className="mb-2 text-[10px] uppercase tracking-wider text-slate-500">
                Selected connection
              </div>

              <div className="text-xs font-semibold text-white">
                {selectedConnection.name}
              </div>

              <div className="mt-1 text-[10px] text-slate-500">
                {selectedConnection.host || "Local database"}
                {selectedConnection.port ? `:${selectedConnection.port}` : ""}
              </div>

              <button
                type="button"
                onClick={() => void deleteConnection()}
                disabled={loading}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-rose-400/20 px-3 py-2 text-xs text-rose-300 hover:bg-rose-400/10 disabled:opacity-50">
                <Trash2 size={13} />
                Delete connection
              </button>
            </div>
          )}
        </aside>

        {/* MAIN CONTENT */}

        <main className="min-w-0 space-y-5">
          {/* DATABASE EXPLORER */}

          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Database size={16} className="text-indigo-300" />
                Database Explorer
              </div>

              <button
                type="button"
                className="icon-button"
                title="Refresh explorer"
                disabled={
                  explorerLoading ||
                  !connectionId ||
                  selectedConnection?.db_type !== "postgresql"
                }
                onClick={() => void loadSchemas()}>
                <RefreshCw size={14} />
              </button>
            </div>

            {!connectionId ? (
              <div className="p-5 text-xs text-slate-500">
                Select a database connection to explore its schemas and tables.
              </div>
            ) : selectedConnection?.db_type !== "postgresql" ? (
              <div className="p-5 text-xs text-slate-500">
                Schema and table exploration through the Python analytics
                service currently supports PostgreSQL connections.
              </div>
            ) : (
              <div className="grid min-h-64 md:grid-cols-[180px_220px_1fr]">
                {/* SCHEMAS */}

                <div className="border-b border-slate-800 p-3 md:border-b-0 md:border-r">
                  <div className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Schemas
                  </div>

                  <div className="space-y-1">
                    {schemas.map((schema) => (
                      <button
                        type="button"
                        key={schema}
                        onClick={() => {
                          setSelectedSchema(schema);
                          void loadTables(schema);
                        }}
                        className={`w-full rounded-lg px-3 py-2 text-left text-xs ${
                          selectedSchema === schema
                            ? "bg-indigo-400/10 text-indigo-300"
                            : "text-slate-400 hover:bg-slate-800"
                        }`}>
                        {schema}
                      </button>
                    ))}

                    {!schemas.length && (
                      <p className="text-xs text-slate-600">
                        {explorerLoading
                          ? "Loading schemas..."
                          : "No schemas loaded."}
                      </p>
                    )}
                  </div>
                </div>

                {/* TABLES */}

                <div className="border-b border-slate-800 p-3 md:border-b-0 md:border-r">
                  <div className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Tables
                  </div>

                  <div className="space-y-1">
                    {tables.map((table) => (
                      <button
                        type="button"
                        key={table}
                        onClick={() => void loadTableDetails(table)}
                        className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs ${
                          selectedTable === table
                            ? "bg-indigo-400/10 text-indigo-300"
                            : "text-slate-400 hover:bg-slate-800"
                        }`}>
                        <Table2 size={13} />
                        <span className="truncate">{table}</span>
                      </button>
                    ))}

                    {!tables.length && (
                      <p className="text-xs text-slate-600">
                        {explorerLoading
                          ? "Loading tables..."
                          : "Select a schema to view tables."}
                      </p>
                    )}
                  </div>
                </div>

                {/* TABLE DETAILS, PROFILE AND AGGREGATION */}

                <div className="min-w-0 space-y-5 p-4">
                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Table details
                      </div>

                      {selectedTable && (
                        <button
                          type="button"
                          onClick={() => void loadTableProfile(selectedTable)}
                          disabled={profileLoading || explorerLoading}
                          className="secondary-button">
                          <Sparkles size={13} />
                          {profileLoading ? "Analyzing..." : "Profile table"}
                        </button>
                      )}
                    </div>

                    {explorerLoading ? (
                      <p className="text-xs text-slate-500">
                        Loading database metadata...
                      </p>
                    ) : tableDetails ? (
                      <pre className="max-h-64 overflow-auto rounded-lg bg-slate-950 p-3 text-xs leading-6 text-slate-300">
                        {JSON.stringify(tableDetails, null, 2)}
                      </pre>
                    ) : (
                      <p className="text-xs text-slate-600">
                        Select a table to inspect its columns and metadata.
                      </p>
                    )}

                    {profileLoading && (
                      <p className="mt-3 text-xs text-indigo-300">
                        Analyzing table statistics...
                      </p>
                    )}

                    {tableProfile && (
                      <div className="mt-4 border-t border-slate-800 pt-4">
                        <div className="mb-3 text-xs font-semibold text-white">
                          Table Profile
                        </div>

                        <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-3 text-xs leading-6 text-slate-300">
                          {JSON.stringify(tableProfile, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>

                  {/* TABLE AGGREGATION */}

                  <div className="border-t border-slate-800 pt-5">
                    <div className="mb-4">
                      <h2 className="text-sm font-semibold text-white">
                        Table Aggregation
                      </h2>

                      <p className="mt-1 text-xs text-slate-500">
                        Calculate multiple aggregate values and group results by
                        columns.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-300">
                          Aggregation operations
                        </span>

                        <button
                          type="button"
                          onClick={addAggregationOperation}
                          disabled={!selectedTable}
                          className="secondary-button">
                          <Plus size={13} />
                          Add operation
                        </button>
                      </div>

                      {aggregationOperations.map((item, index) => (
                        <div
                          key={item.id}
                          className="grid grid-cols-1 items-end gap-3 rounded-lg border border-slate-800 bg-slate-900/40 p-3 md:grid-cols-[1fr_1fr_auto]">
                          <label className="block text-xs text-slate-400">
                            Column
                            <input
                              value={item.column}
                              onChange={(event) =>
                                updateAggregationOperation(
                                  item.id,
                                  "column",
                                  event.target.value,
                                )
                              }
                              placeholder="amount or *"
                              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400"
                            />
                          </label>

                          <label className="block text-xs text-slate-400">
                            Operation
                            <select
                              value={item.operation}
                              onChange={(event) =>
                                updateAggregationOperation(
                                  item.id,
                                  "operation",
                                  event.target.value,
                                )
                              }
                              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400">
                              <option value="count">COUNT</option>
                              <option value="sum">SUM</option>
                              <option value="avg">AVG</option>
                              <option value="min">MIN</option>
                              <option value="max">MAX</option>
                            </select>
                          </label>

                          <button
                            type="button"
                            onClick={() => removeAggregationOperation(item.id)}
                            disabled={aggregationOperations.length === 1}
                            className="rounded-lg border border-rose-400/20 px-3 py-2 text-xs text-rose-300 hover:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-40">
                            <Trash2 size={14} />
                          </button>

                          <span className="text-[10px] text-slate-600 md:col-span-3">
                            Operation {index + 1}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <label className="block text-xs text-slate-400">
                        Group by columns
                        <input
                          value={groupByInput}
                          onChange={(event) =>
                            setGroupByInput(event.target.value)
                          }
                          placeholder="status, category (optional)"
                          className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400"
                        />
                        <span className="mt-1 block text-[10px] text-slate-500">
                          Separate multiple column names with commas.
                        </span>
                      </label>

                      <label className="block text-xs text-slate-400">
                        Result limit
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          value={aggregateLimit}
                          onChange={(event) =>
                            setAggregateLimit(
                              Math.min(
                                10000,
                                Math.max(1, Number(event.target.value) || 1),
                              ),
                            )
                          }
                          className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-400"
                        />
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => void runAggregation()}
                      disabled={
                        aggregationLoading || !connectionId || !selectedTable
                      }
                      className="primary-button mt-4">
                      <Play size={14} />
                      {aggregationLoading
                        ? "Calculating..."
                        : "Run aggregation"}
                    </button>

                    {aggregationResult && (
                      <div className="mt-5">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-white">
                            Aggregation Results
                          </h3>

                          <span className="text-[10px] text-slate-500">
                            {aggregationResult.row_count} rows returned
                          </span>
                        </div>

                        {aggregationResult.rows.length > 0 ? (
                          <div className="overflow-x-auto rounded-lg border border-slate-800">
                            <table className="min-w-full text-xs">
                              <thead className="bg-slate-900">
                                <tr>
                                  {Object.keys(aggregationResult.rows[0]).map(
                                    (column) => (
                                      <th
                                        key={column}
                                        className="whitespace-nowrap px-4 py-3 text-left font-semibold text-slate-300">
                                        {column}
                                      </th>
                                    ),
                                  )}
                                </tr>
                              </thead>

                              <tbody>
                                {aggregationResult.rows.map((row, index) => (
                                  <tr
                                    key={index}
                                    className="border-t border-slate-800">
                                    {Object.keys(aggregationResult.rows[0]).map(
                                      (column) => (
                                        <td
                                          key={column}
                                          className="whitespace-nowrap px-4 py-3 text-slate-400">
                                          {String(row[column] ?? "NULL")}
                                        </td>
                                      ),
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">
                            The aggregation returned no rows.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* CREATE CONNECTION FORM */}

          {showConnectionForm && (
            <section className="panel p-5">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Add database connection
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    Configure the database credentials for your organization.
                  </p>
                </div>

                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setShowConnectionForm(false)}
                  title="Close">
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={createConnection} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs text-slate-400">
                    Connection name
                    <input
                      required
                      minLength={2}
                      maxLength={150}
                      value={form.name}
                      onChange={(event) =>
                        updateForm("name", event.target.value)
                      }
                      placeholder="Production database"
                      className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
                    />
                  </label>

                  <label className="block text-xs text-slate-400">
                    Database type
                    <select
                      value={form.db_type}
                      onChange={(event) => {
                        const type = event.target.value as DbType;

                        updateForm("db_type", type);

                        updateForm(
                          "port",
                          type === "postgresql"
                            ? "5432"
                            : type === "mysql"
                              ? "3306"
                              : type === "sqlserver"
                                ? "1433"
                                : "",
                        );
                      }}
                      className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400">
                      <option value="postgresql">PostgreSQL</option>
                      <option value="mysql">MySQL</option>
                      <option value="sqlserver">SQL Server</option>
                      <option value="sqlite">SQLite</option>
                    </select>
                  </label>
                </div>

                {form.db_type === "sqlite" ? (
                  <label className="block text-xs text-slate-400">
                    Database file path
                    <input
                      required
                      value={form.filename}
                      onChange={(event) =>
                        updateForm("filename", event.target.value)
                      }
                      placeholder="/absolute/path/to/database.sqlite"
                      className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
                    />
                  </label>
                ) : (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-xs text-slate-400">
                        Host
                        <input
                          required
                          value={form.host}
                          onChange={(event) =>
                            updateForm("host", event.target.value)
                          }
                          placeholder="localhost"
                          className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
                        />
                      </label>

                      <label className="block text-xs text-slate-400">
                        Port
                        <input
                          required
                          type="number"
                          min={1}
                          max={65535}
                          value={form.port}
                          onChange={(event) =>
                            updateForm("port", event.target.value)
                          }
                          className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
                        />
                      </label>

                      <label className="block text-xs text-slate-400">
                        Database name
                        <input
                          required
                          value={form.database_name}
                          onChange={(event) =>
                            updateForm("database_name", event.target.value)
                          }
                          placeholder="analytics_db"
                          className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
                        />
                      </label>

                      <label className="block text-xs text-slate-400">
                        Username
                        <input
                          required
                          value={form.username}
                          onChange={(event) =>
                            updateForm("username", event.target.value)
                          }
                          placeholder="database_user"
                          className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
                        />
                      </label>
                    </div>

                    <label className="block text-xs text-slate-400">
                      Password
                      <input
                        required
                        type="password"
                        value={form.password}
                        onChange={(event) =>
                          updateForm("password", event.target.value)
                        }
                        autoComplete="new-password"
                        className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
                      />
                    </label>
                  </>
                )}

                <div className="flex flex-wrap gap-5">
                  {form.db_type !== "sqlite" && (
                    <label className="flex items-center gap-2 text-xs text-slate-400">
                      <input
                        type="checkbox"
                        checked={form.ssl_enabled}
                        onChange={(event) =>
                          updateForm("ssl_enabled", event.target.checked)
                        }
                      />
                      Enable SSL
                    </label>
                  )}

                  <label className="flex items-center gap-2 text-xs text-slate-400">
                    <input
                      type="checkbox"
                      checked={form.read_only}
                      onChange={(event) =>
                        updateForm("read_only", event.target.checked)
                      }
                    />
                    Read-only connection
                  </label>
                </div>

                <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setShowConnectionForm(false)}
                    disabled={loading}>
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="primary-button"
                    disabled={loading}>
                    <Plus size={14} />
                    {loading ? "Creating..." : "Create connection"}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* QUERY EDITOR */}

          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Table2 size={15} />
                Query editor
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  className="icon-button"
                  title="Trim query whitespace"
                  onClick={() => setSql(sql.trim())}>
                  <Sparkles size={15} />
                </button>

                <button
                  type="button"
                  className="icon-button"
                  title="Saved queries coming soon"
                  disabled>
                  <Save size={15} />
                </button>
              </div>
            </div>

            <textarea
              value={sql}
              onChange={(event) => setSql(event.target.value)}
              className="min-h-52 w-full resize-y border-0 bg-slate-950/70 p-4 font-mono text-sm leading-6 text-slate-200 outline-none"
              spellCheck={false}
              placeholder="SELECT * FROM your_table LIMIT 100;"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 px-4 py-3">
              <span className="text-[10px] text-slate-500">
                SELECT, CTE, JOIN, GROUP BY and window queries supported
              </span>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void testConnection()}
                  className="secondary-button"
                  disabled={loading || !connectionId}>
                  Test connection
                </button>

                <button
                  type="button"
                  onClick={() => void execute()}
                  className="primary-button"
                  disabled={loading || !connectionId}>
                  <Play size={14} />
                  {loading ? "Running..." : "Run query"}
                </button>
              </div>
            </div>
          </section>

          {/* QUERY HISTORY */}

          <section className="panel p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Query History
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Review and reuse previously executed SQL queries.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void loadHistory()}
                disabled={historyLoading || !connectionId}
                className="secondary-button">
                <RefreshCw size={13} />
                {historyLoading ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            {!connectionId ? (
              <p className="text-xs text-slate-500">
                Select a database connection to view query history.
              </p>
            ) : queryHistory.length === 0 && !historyLoading ? (
              <p className="text-xs text-slate-500">No query history found.</p>
            ) : (
              <div className="space-y-3">
                {queryHistory.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2 py-1 text-[10px] font-medium ${
                          item.status.toLowerCase() === "success"
                            ? "bg-emerald-400/10 text-emerald-300"
                            : item.status.toLowerCase() === "failed" ||
                                item.status.toLowerCase() === "error"
                              ? "bg-rose-400/10 text-rose-300"
                              : "bg-slate-700 text-slate-300"
                        }`}>
                        {item.status}
                      </span>

                      <span className="text-[10px] text-slate-500">
                        {item.created_at
                          ? new Date(item.created_at).toLocaleString()
                          : "Date unavailable"}
                      </span>
                    </div>

                    <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-slate-950 p-3 text-xs leading-5 text-slate-300">
                      {item.query || "Query text unavailable"}
                    </pre>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      {item.execution_time_ms !== undefined && (
                        <span className="text-[10px] text-slate-500">
                          Execution time: {item.execution_time_ms} ms
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setSql(item.query);
                          setError("");
                        }}
                        disabled={!item.query}
                        className="secondary-button">
                        Load into editor
                      </button>
                    </div>

                    {item.error_message && (
                      <p className="mt-2 text-xs text-rose-300">
                        {item.error_message}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ERROR AND SUCCESS MESSAGES */}

          {error && (
            <div className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {notice && (
            <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-xs text-emerald-200">
              {notice}
            </div>
          )}

          {/* QUERY RESULTS */}

          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="text-sm font-semibold text-white">Results</div>

              {result && (
                <span className="text-[10px] text-slate-500">
                  {result.row_count ?? result.rows.length} rows
                  {" · "}
                  {result.durationMs} ms
                  {result.truncated ? " · Results limited" : ""}
                </span>
              )}

              {aggregationResult && (
                <div className="mt-6">
                  <SqlChartBuilder rows={aggregationResult.rows} />
                </div>
              )}
              {/* {queryResult && (
                <div className="mt-6">
                  <SqlChartBuilder rows={queryResult.rows} />
                </div>
              )} */}
            </div>

            <div className="overflow-auto">
              {result ? (
                <table className="w-full min-w-150 text-left text-xs">
                  <thead className="bg-slate-900/80 text-slate-400">
                    <tr>
                      {result.columns.map((column) => (
                        <th
                          key={column}
                          className="border-b border-slate-800 px-4 py-3">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {result.rows.map((row, index) => (
                      <tr key={index} className="border-b border-slate-800/70">
                        {result.columns.map((column) => (
                          <td
                            key={column}
                            className="max-w-70 truncate px-4 py-3 text-slate-300">
                            {String(row[column] ?? "NULL")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="p-10 text-center text-xs text-slate-500">
                  {connectionId
                    ? "Run a query to view tabular results."
                    : "Create or select a database connection to get started."}
                </div>
              )}
            </div>
          </section>
        </main>
      </div>
    </>
  );
}
