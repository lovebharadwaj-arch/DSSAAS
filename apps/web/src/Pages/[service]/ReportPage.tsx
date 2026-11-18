import {
  Activity,
  AlertCircle,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import PageHeader from "../../component/dashboard/PageHeader";
import { apiRequest } from "../../lib/api";
import {
  getModelArtifactStatus,
  getModelSchema,
  listModels,
  listTrainingJobs,
  type MLArtifactStatus,
  type MLModelSummary,
  type TrainingJobSummary,
} from "../../service/mlTrainingService";

function cx(...values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(" ");
}

function formatDate(value?: string | null) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString();
}

function formatMetric(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toLocaleString(undefined, { maximumFractionDigits: 4 })
    : "—";
}

function statusClass(status: string) {
  if (["ready", "completed", "production"].includes(status.toLowerCase())) {
    return "border-emerald-500/20 bg-emerald-500/10 text-emerald-300";
  }
  if (["running", "training"].includes(status.toLowerCase())) {
    return "border-blue-500/20 bg-blue-500/10 text-blue-300";
  }
  if (["failed", "archived"].includes(status.toLowerCase())) {
    return "border-red-500/20 bg-red-500/10 text-red-300";
  }
  return "border-amber-500/20 bg-amber-500/10 text-amber-300";
}

export default function ReportsPage() {
  const [models, setModels] = useState<MLModelSummary[]>([]);
  const [jobs, setJobs] = useState<TrainingJobSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedModel, setSelectedModel] = useState<MLModelSummary | null>(
    null,
  );
  const [details, setDetails] = useState<Record<string, unknown> | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [schemaCount, setSchemaCount] = useState<number | null>(null);
  const [artifactStatus, setArtifactStatus] = useState<MLArtifactStatus | null>(
    null,
  );

  const loadReports = useCallback(async (isRefresh = false) => {
    try {
      isRefresh ? setRefreshing(true) : setLoading(true);
      setError(null);

      const token = sessionStorage.getItem("accessToken");
      const organizationId = sessionStorage.getItem("organizationId");
      if (!token || !organizationId)
        throw new Error("Authentication or organization data is missing.");

      const [modelsResult, jobsResult] = await Promise.allSettled([
        listModels(organizationId, token),
        listTrainingJobs(organizationId, token),
      ]);

      if (modelsResult.status === "rejected") throw modelsResult.reason;

      setModels(
        Array.isArray(modelsResult.value.models)
          ? modelsResult.value.models
          : [],
      );
      setJobs(
        jobsResult.status === "fulfilled" &&
          Array.isArray(jobsResult.value.jobs)
          ? jobsResult.value.jobs
          : [],
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load model reports.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  useEffect(() => {
    if (!selectedModel) {
      setDetails(null);
      setSchemaCount(null);
      setArtifactStatus(null);
      return;
    }

    let cancelled = false;
    async function loadDetails() {
      try {
        setDetailsLoading(true);
        const token = sessionStorage.getItem("accessToken") ?? "";
        const organizationId = sessionStorage.getItem("organizationId") ?? "";

        const [detailResult, schemaResult, artifactResult] =
          await Promise.allSettled([
            apiRequest<{ success: boolean; model: Record<string, unknown> }>(
              `/organizations/${encodeURIComponent(organizationId)}/models/${encodeURIComponent(selectedModel!.id)}/details`,
              token,
            ),
            getModelSchema(organizationId, selectedModel!.id, token),
            getModelArtifactStatus(organizationId, selectedModel!.id, token),
          ]);

        if (cancelled) return;
        setDetails(
          detailResult.status === "fulfilled" ? detailResult.value.model : null,
        );
        setSchemaCount(
          schemaResult.status === "fulfilled"
            ? (schemaResult.value.schema.features?.length ?? 0)
            : null,
        );
        setArtifactStatus(
          artifactResult.status === "fulfilled"
            ? artifactResult.value.artifactStatus
            : null,
        );
      } finally {
        if (!cancelled) setDetailsLoading(false);
      }
    }

    void loadDetails();
    return () => {
      cancelled = true;
    };
  }, [selectedModel]);

  const filteredModels = useMemo(() => {
    const query = search.trim().toLowerCase();
    return models.filter((model) => {
      const matchesSearch =
        !query ||
        [model.name, model.algorithm, model.task_type, model.status].some(
          (value) => String(value).toLowerCase().includes(query),
        );
      const matchesStatus =
        statusFilter === "all" || model.status.toLowerCase() === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [models, search, statusFilter]);

  const statuses = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const model of models) {
      const key = model.status.toLowerCase();
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [models]);

  function exportReport(model: MLModelSummary) {
    const report = {
      report_type: "trained_model_report",
      generated_at: new Date().toISOString(),
      model,
      training_job:
        jobs.find(
          (job) =>
            job.id ===
            (model as MLModelSummary & { analysis_job_id?: string })
              .analysis_job_id,
        ) ?? null,
      artifact_status: artifactStatus,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${model.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-report.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader
        eyebrow="REPORTING"
        title="Model Reports"
        subtitle="Live reports generated from trained models, training jobs, artifacts, metrics, and model versions."
        action={refreshing ? "Refreshing..." : "Refresh reports"}
        onAction={() => void loadReports(true)}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Trained models",
            value: models.length,
            icon: BrainCircuit,
            tone: "violet",
          },
          {
            label: "Completed jobs",
            value: jobs.filter((job) => job.status === "completed").length,
            icon: CheckCircle2,
            tone: "emerald",
          },
          {
            label: "Production ready",
            value: statuses.ready ?? statuses.completed ?? 0,
            icon: Activity,
            tone: "blue",
          },
          {
            label: "Needs attention",
            value: (statuses.failed ?? 0) + (statuses.archived ?? 0),
            icon: AlertCircle,
            tone: "amber",
          },
        ].map((item) => (
          <div key={item.label} className="panel p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">{item.label}</p>
                <p className="mt-2 text-2xl font-semibold text-white">
                  {loading ? "—" : item.value}
                </p>
              </div>
              <div className={cx("stat-icon", `tone-${item.tone}`)}>
                <item.icon size={18} />
              </div>
            </div>
          </div>
        ))}
      </div>

      <section className="panel mt-5 p-5 sm:p-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-semibold text-white">Trained model reports</h2>
            <p className="mt-1 text-xs text-slate-500">
              Select a report card to inspect cross-service model details.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3">
              <Search size={14} className="text-slate-500" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search reports"
                className="w-40 bg-transparent text-xs text-white outline-none placeholder:text-slate-600"
              />
            </label>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-9 rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-300 outline-none">
              <option value="all">All statuses</option>
              {[
                ...new Set(models.map((model) => model.status.toLowerCase())),
              ].map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-xs text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-52 animate-pulse rounded-xl border border-slate-800 bg-slate-900/40"
              />
            ))}
          </div>
        ) : filteredModels.length ? (
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredModels.map((model) => {
              const metricEntries = Object.entries(model.metrics ?? {}).slice(
                0,
                3,
              );
              return (
                <article
                  key={model.id}
                  className="group rounded-xl border border-slate-800 bg-slate-950/50 p-5 transition hover:-translate-y-0.5 hover:border-indigo-500/40">
                  <div className="flex items-start justify-between gap-3">
                    <div className="stat-icon tone-violet">
                      <BrainCircuit size={18} />
                    </div>
                    <span
                      className={cx(
                        "rounded-full border px-2 py-1 text-[10px] font-medium",
                        statusClass(model.status),
                      )}>
                      {model.status}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedModel(model)}
                    className="mt-4 w-full text-left">
                    <h3 className="truncate text-sm font-semibold text-white group-hover:text-indigo-200">
                      {model.name}
                    </h3>
                    <p className="mt-1 text-xs capitalize text-slate-500">
                      {model.task_type} · {model.algorithm}
                    </p>
                  </button>
                  <div className="mt-5 grid grid-cols-3 gap-2 border-y border-slate-800 py-4">
                    {metricEntries.length ? (
                      metricEntries.map(([name, value]) => (
                        <div key={name} className="min-w-0">
                          <p className="truncate text-[10px] uppercase text-slate-500">
                            {name}
                          </p>
                          <p className="mt-1 text-sm font-semibold text-slate-200">
                            {formatMetric(value)}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="col-span-3 text-xs text-slate-500">
                        No evaluation metrics available
                      </p>
                    )}
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-[10px] text-slate-500">
                      v{model.version ?? 1} · {formatDate(model.created_at)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedModel(model)}
                      className="flex items-center gap-1 text-xs font-semibold text-indigo-300">
                      View report
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-6 flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 text-center">
            <BrainCircuit size={24} className="text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-300">
              No model reports found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Train a model to generate the first live report.
            </p>
          </div>
        )}
      </section>

      <section className="panel mt-5 p-5 sm:p-6">
        <h2 className="font-semibold text-white">Training activity</h2>
        <p className="mt-1 text-xs text-slate-500">
          Recent training jobs from the ML service
        </p>
        <div className="mt-5 space-y-3">
          {jobs.slice(0, 8).map((job) => (
            <div
              key={job.id}
              className="flex items-center gap-3 rounded-lg border border-slate-800/70 px-4 py-3">
              <div
                className={cx(
                  "activity-icon",
                  job.status === "failed" ? "tone-red" : "tone-blue",
                )}>
                {job.status === "failed" ? (
                  <AlertCircle size={16} />
                ) : (
                  <Clock size={16} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-slate-300">
                  {job.job_type.replaceAll("_", " ")}
                </p>
                {job.error_message && (
                  <p className="mt-1 truncate text-[10px] text-red-300">
                    {job.error_message}
                  </p>
                )}
              </div>
              <span
                className={cx(
                  "rounded-full border px-2 py-1 text-[10px]",
                  statusClass(job.status),
                )}>
                {job.status}
              </span>
              <span className="hidden text-[10px] text-slate-500 sm:block">
                {formatDate(job.finished_at ?? job.created_at)}
              </span>
            </div>
          ))}
          {!jobs.length && (
            <p className="py-8 text-center text-xs text-slate-500">
              No training activity yet.
            </p>
          )}
        </div>
      </section>

      {selectedModel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="sticky top-0 flex items-start justify-between border-b border-slate-800 bg-slate-900 px-6 py-5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-indigo-300">
                  Model report
                </p>
                <h2 className="mt-1 text-lg font-semibold text-white">
                  {selectedModel.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedModel(null)}
                className="icon-button"
                aria-label="Close report">
                <X size={16} />
              </button>
            </div>
            <div className="p-6">
              {detailsLoading ? (
                <div className="flex h-40 items-center justify-center">
                  <RefreshCw
                    size={20}
                    className="animate-spin text-indigo-400"
                  />
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      ["Model ID", selectedModel.id],
                      ["Algorithm", selectedModel.algorithm],
                      ["Task", selectedModel.task_type],
                      ["Version", `v${selectedModel.version ?? 1}`],
                      ["Status", selectedModel.status],
                      ["Created", formatDate(selectedModel.created_at)],
                      [
                        "Artifact",
                        artifactStatus
                          ? artifactStatus.complete
                            ? "Complete"
                            : "Incomplete"
                          : "Unknown",
                      ],
                      ["Input features", schemaCount ?? "Unknown"],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="rounded-lg border border-slate-800 bg-slate-950/50 p-4">
                        <p className="text-[10px] uppercase text-slate-500">
                          {label}
                        </p>
                        <p className="mt-2 break-all text-xs font-medium text-slate-200">
                          {value}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-5 rounded-lg border border-slate-800 p-4">
                    <p className="text-xs font-semibold text-white">
                      Evaluation metrics
                    </p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      {Object.entries(selectedModel.metrics ?? {}).map(
                        ([key, value]) => (
                          <div
                            key={key}
                            className="rounded-lg bg-slate-950 px-3 py-3">
                            <p className="truncate text-[10px] text-slate-500">
                              {key}
                            </p>
                            <p className="mt-1 text-sm font-semibold text-slate-200">
                              {formatMetric(value)}
                            </p>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                  {details && (
                    <div className="mt-5 rounded-lg border border-slate-800 p-4">
                      <p className="text-xs font-semibold text-white">
                        Training details
                      </p>
                      <dl className="mt-3 space-y-2 text-xs">
                        {(
                          [
                            ["Training status", details.training_status],
                            ["Started", details.training_started_at],
                            ["Finished", details.training_finished_at],
                            ["Error", details.training_error],
                          ] as [string, unknown][]
                        ).map(([label, value]) => (
                          <div
                            key={label}
                            className="flex gap-3 border-b border-slate-800/60 pb-2 last:border-0">
                            <dt className="w-28 shrink-0 text-slate-500">
                              {label}
                            </dt>
                            <dd className="break-words text-slate-300">
                              {value ? String(value) : "—"}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => exportReport(selectedModel)}
                    className="mt-5 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-500">
                    <Download size={14} /> Export model report
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
