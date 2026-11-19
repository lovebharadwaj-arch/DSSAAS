import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Database,
  Filter,
  Gauge,
  Target,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import MiniChart from "../../component/dashboard/MiniChart.tsx";
import PageHeader from "../../component/dashboard/PageHeader.tsx";
import StatCard from "../../component/dashboard/StatCard.tsx";
import {
  getModelArtifactStatus,
  getModelSchema,
  listModels,
  type MLFeatureSchema,
  type MLModelSummary,
} from "../../service/mlTrainingService";

function cx(...values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(" ");
}

function formatMetricValue(value: number) {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

export default function AnalyticsPage() {
  const [models, setModels] = useState<MLModelSummary[]>([]);
  const [schemas, setSchemas] = useState<Record<string, MLFeatureSchema>>({});
  const [selectedModelId, setSelectedModelId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = sessionStorage.getItem("accessToken") ?? "";
    const organizationId = sessionStorage.getItem("organizationId") ?? "";
    if (!token || !organizationId) {
      setLoading(false);
      return;
    }

    void listModels(organizationId, token)
      .then(async ({ models: records }) => {
        const reportModels = Array.isArray(records) ? records : [];
        setModels(reportModels);
        setSelectedModelId((current) => current || reportModels[0]?.id || "");

        const loadedSchemas = await Promise.allSettled(
          reportModels.map(async (model) => {
            const status = await getModelArtifactStatus(
              organizationId,
              model.id,
              token,
            );

            if (!status.artifactStatus.schema.exists) {
              throw new Error("Schema artifact is unavailable.");
            }

            return getModelSchema(organizationId, model.id, token);
          }),
        );

        const schemaMap: Record<string, MLFeatureSchema> = {};
        loadedSchemas.forEach((result, index) => {
          if (result.status === "fulfilled") {
            schemaMap[reportModels[index].id] = result.value.schema;
          }
        });
        setSchemas(schemaMap);
      })
      .catch(() => {
        setModels([]);
        setSchemas({});
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedModel = useMemo(
    () => models.find((model) => model.id === selectedModelId) ?? null,
    [models, selectedModelId],
  );

  const selectedSchema = selectedModelId ? schemas[selectedModelId] : undefined;

  const metricEntries = useMemo(
    () => Object.entries(selectedModel?.metrics ?? {}).slice(0, 8),
    [selectedModel],
  );

  const chartValues = useMemo(() => {
    if (!metricEntries.length) return [];
    const numeric = metricEntries
      .map(([, value]) => Number(value))
      .filter(Number.isFinite);
    if (!numeric.length) return [];
    const max = Math.max(...numeric);
    const min = Math.min(...numeric);
    const range = max - min;
    return numeric.map((value) =>
      range > 0 ? 18 + ((value - min) / range) * 82 : 65,
    );
  }, [metricEntries]);

  const reportCount = models.length;
  const readyCount = models.filter((model) =>
    ["ready", "completed", "production"].includes(model.status.toLowerCase()),
  ).length;

  return (
    <>
      <PageHeader
        eyebrow="INSIGHTS & EXPLORATION"
        title="Analytics"
        subtitle="Analytics generated from trained reports, model metrics, task types, and target columns."
        action="Refresh analytics"
        onAction={() => window.location.reload()}
      />

      <section className="panel mb-5 p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-white">Analysis report</h2>
            <p className="mt-1 text-xs text-slate-500">
              Select a report to change every analytics value dynamically.
            </p>
          </div>
          <select
            value={selectedModelId}
            onChange={(event) => setSelectedModelId(event.target.value)}
            className="dark-select min-w-64"
            disabled={loading || !models.length}>
            {!models.length && <option value="">No reports available</option>}
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Reports"
          value={loading ? "—" : reportCount}
          change={`${readyCount} ready`}
          icon={Database}
          color="emerald"
        />
        <StatCard
          label="Target column"
          value={selectedSchema?.target_column || "Not available"}
          change={selectedModel?.task_type || "—"}
          icon={Target}
          color="blue"
        />
        <StatCard
          label="Input features"
          value={selectedSchema?.features.length ?? 0}
          change={selectedSchema ? "Dynamic schema" : "Loading schema"}
          icon={Gauge}
          color="violet"
        />
        <StatCard
          label="Evaluation metrics"
          value={metricEntries.length}
          change={selectedModel?.algorithm || "—"}
          icon={BarChart3}
          color="amber"
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <section className="panel p-5 sm:p-6">
          <div className="mb-5">
            <h2 className="font-semibold text-white">Metric performance</h2>
            <p className="mt-1 text-xs text-slate-500">
              {selectedModel
                ? `${selectedModel.name} · ${selectedModel.task_type}`
                : "Select a trained report"}
            </p>
          </div>
          {chartValues.length ? (
            <MiniChart type="line" values={chartValues} />
          ) : (
            <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500">
              No evaluation metrics available
            </div>
          )}
          {metricEntries.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
              {metricEntries.map(([name, value]) => (
                <div key={name} className="rounded-xl bg-slate-900/70 p-3">
                  <div
                    className="truncate text-[10px] uppercase text-slate-500"
                    title={name}>
                    {name.replaceAll("_", " ")}
                  </div>
                  <div className="mt-1 text-lg font-bold text-white">
                    {formatMetricValue(Number(value))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel p-5 sm:p-6">
          <h2 className="font-semibold text-white">Report configuration</h2>
          <p className="mt-1 text-xs text-slate-500">
            Columns and settings for the selected report
          </p>
          {selectedSchema ? (
            <div className="mt-5 space-y-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <p className="text-[10px] uppercase text-slate-500">
                  Target column
                </p>
                <p className="mt-2 text-sm font-semibold text-indigo-300">
                  {selectedSchema.target_column}
                </p>
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {selectedSchema.features.map((feature) => (
                  <div
                    key={feature.name}
                    className="flex items-center justify-between rounded-lg border border-slate-800/70 px-3 py-2">
                    <span className="truncate text-xs text-slate-300">
                      {feature.name}
                    </span>
                    <span className="ml-3 text-[10px] text-slate-500">
                      {feature.type}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-5 flex h-52 items-center justify-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500">
              {loading ? "Loading report schema..." : "Select a trained report"}
            </div>
          )}
        </section>
      </div>

      <section className="panel mt-5 p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-white">Available reports</h2>
            <p className="mt-1 text-xs text-slate-500">
              Choose a report to update the analytics dashboard
            </p>
          </div>
          <button className="secondary-button">
            <Filter size={14} /> Filter
          </button>
        </div>
        {models.length ? (
          <div className="grid gap-3 md:grid-cols-3">
            {models.map((model) => {
              const schema = schemas[model.id];
              const active = model.id === selectedModelId;
              return (
                <button
                  type="button"
                  key={model.id}
                  onClick={() => setSelectedModelId(model.id)}
                  className={cx(
                    "text-left rounded-xl border p-4 transition",
                    active
                      ? "border-indigo-500/50 bg-indigo-500/10"
                      : "border-slate-800 bg-slate-900/40 hover:border-slate-700",
                  )}>
                  <div
                    className={cx(
                      "stat-icon mb-3",
                      active ? "tone-violet" : "tone-blue",
                    )}>
                    <BrainCircuit size={17} />
                  </div>
                  <div className="truncate text-sm font-semibold text-white">
                    {model.name}
                  </div>
                  <div className="mt-2 text-[10px] text-slate-500">
                    {model.task_type} · Target:{" "}
                    {schema?.target_column || "Loading..."}
                  </div>
                  <div className="mt-4 text-xs font-semibold text-indigo-300">
                    Open report <ArrowRight size={12} className="ml-1 inline" />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 text-center">
            <BrainCircuit size={24} className="text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-300">
              No reports found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Train a model to generate analytics.
            </p>
          </div>
        )}
      </section>
    </>
  );
}
