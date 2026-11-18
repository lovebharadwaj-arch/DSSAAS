import { useEffect, useMemo, useState } from "react";

import {
  ArrowRight,
  BrainCircuit,
  Database,
  FileCheck2,
  FileSpreadsheet,
  LineChart,
  MoreHorizontal,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { Activity } from "react";
import MiniChart from "../component/dashboard/MiniChart";
import PageHeader from "../component/dashboard/PageHeader";
import StatCard from "../component/dashboard/StatCard";
import { listDatasets, type DatasetRecord } from "../service/datasetService";
import {
  listModels,
  listTrainingJobs,
  type MLModelSummary,
  type TrainingJobSummary,
} from "../service/mlTrainingService";
import DatasetTable from "./[service]/DatasetTable";

type PageKey =
  | "Dashboard"
  | "Datasets"
  | "Analytics"
  | "AI Services"
  | "ML Workspace"
  | "DL Workspace"
  | "NLP Workspace"
  | "Computer Vision Workspace"
  | "AI Workspace"
  | "Models"
  | "CSV Corrector"
  | "Reports"
  | "Team"
  | "Settings"
  | "Login"
  | "Signup";

export default function Dashboard({
  setPage,
}: {
  setPage: React.Dispatch<React.SetStateAction<any>>;
}) {
  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [models, setModels] = useState<MLModelSummary[]>([]);
  const [jobs, setJobs] = useState<TrainingJobSummary[]>([]);

  useEffect(() => {
    async function fetchData() {
      const token =
        sessionStorage.getItem("accessToken") ??
        localStorage.getItem("auth_token") ??
        "";
      const organizationId = sessionStorage.getItem("organizationId") ?? "";

      if (!token || !organizationId) return;

      try {
        const [datasetData, modelData, jobData] = await Promise.all([
          listDatasets(token, organizationId),
          listModels(organizationId, token).then(
            (result) => result.models ?? [],
          ),
          listTrainingJobs(organizationId, token).then((result) => result.jobs),
        ]);

        setDatasets(datasetData);
        setModels(modelData);
        setJobs(jobData);
      } catch {
        // Preserve empty/loading states when a workspace API is unavailable.
      }
    }

    void fetchData();
  }, []);

  const dashboardStats = useMemo(() => {
    const totalRows = datasets.reduce(
      (sum, dataset) => sum + Number(dataset.row_count ?? 0),
      0,
    );
    const totalBytes = datasets.reduce(
      (sum, dataset) => sum + Number(dataset.file_size_bytes ?? 0),
      0,
    );

    const formatBytes = (bytes: number) => {
      if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
      if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
      if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
      return `${bytes} B`;
    };

    return {
      totalRows,
      totalBytes: formatBytes(totalBytes),
    };
  }, [datasets]);

  const activity = useMemo(() => {
    const datasetEvents = datasets.slice(0, 2).map((dataset) => ({
      icon: FileSpreadsheet,
      color: "blue",
      title: `${dataset.name ?? dataset.original_filename ?? "Dataset"} uploaded`,
      meta: `CSV · ${Number(dataset.row_count ?? 0).toLocaleString()} rows`,
      time: dataset.updated_at
        ? new Date(dataset.updated_at).toLocaleString()
        : "Recently",
    }));

    const modelEvents = models.slice(0, 2).map((model) => ({
      icon: BrainCircuit,
      color: "violet",
      title: `${model.name} ${model.status}`,
      meta: `${model.algorithm} · ${model.task_type}`,
      time: model.created_at
        ? new Date(model.created_at).toLocaleString()
        : "Recently",
    }));

    const jobEvents = jobs.slice(0, 2).map((job) => ({
      icon: FileCheck2,
      color: "emerald",
      title: `Training job ${job.status}`,
      meta: job.job_type,
      time: job.created_at
        ? new Date(job.created_at).toLocaleString()
        : "Recently",
    }));

    return [...datasetEvents, ...modelEvents, ...jobEvents].slice(0, 4);
  }, [datasets, models, jobs]);

  function cx(...values: (string | false | null | undefined)[]) {
    return values.filter(Boolean).join(" ");
  }

  return (
    <>
      <PageHeader
        eyebrow="OVERVIEW / MONDAY, OCTOBER 21"
        title="Good afternoon 👋"
        subtitle="Here's what's happening across your data workspace today."
        action="Upload dataset"
        onAction={() => setPage("Datasets")}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total datasets"
          value={String(datasets.length)}
          change={`${dashboardStats.totalRows.toLocaleString()} total rows`}
          icon={Database}
          color="blue"
        />
        <StatCard
          label="Models trained"
          value={String(models.length)}
          change={`${jobs.filter((job) => job.status === "completed").length} completed jobs`}
          icon={BrainCircuit}
          color="violet"
        />
        <StatCard
          label="Training jobs"
          value={String(jobs.length)}
          change={`${jobs.filter((job) => job.status === "running" || job.status === "queued").length} active`}
          icon={Sparkles}
          color="emerald"
        />
        <StatCard
          label="Data processed"
          value={dashboardStats.totalBytes}
          change={`${dashboardStats.totalRows.toLocaleString()} rows`}
          icon={Activity}
          color="amber"
        />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <section className="panel p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-white">Workspace activity</h2>
              <p className="mt-1 text-xs text-slate-500">
                Data processing and model activity
              </p>
            </div>
            <select className="dark-select">
              <option>Last 30 days</option>
              <option>Last 7 days</option>
              <option>Last 90 days</option>
            </select>
          </div>
          <div className="mb-2 flex items-center gap-2">
            <span className="text-2xl font-bold text-white">
              {jobs.length.toLocaleString()}
            </span>
            <span className="rounded-full bg-emerald-400/10 px-2 py-1 text-[10px] font-semibold text-emerald-300">
              {jobs.filter((job) => job.status === "completed").length}{" "}
              completed
            </span>
          </div>
          <MiniChart
            values={jobs
              .slice(-12)
              .map((job, index) =>
                job.status === "completed" ? 80 - index * 3 : 45 - index * 2,
              )}
          />
          <div className="mt-3 flex justify-between text-[10px] text-slate-500">
            {jobs.slice(-5).map((job) => (
              <span key={job.id}>
                {job.created_at
                  ? new Date(job.created_at).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })
                  : "—"}
              </span>
            ))}
          </div>
        </section>
        <section className="panel p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-white">Quick launch</h2>
              <p className="mt-1 text-xs text-slate-500">
                Jump into your next task
              </p>
            </div>
            <Sparkles size={18} className="text-indigo-300" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              {
                name: "Explore data",
                icon: Database,
                color: "blue",
                page: "Datasets" as PageKey,
              },
              {
                name: "Build a model",
                icon: BrainCircuit,
                color: "violet",
                page: "AI Services" as PageKey,
              },
              {
                name: "Analyze trends",
                icon: LineChart,
                color: "emerald",
                page: "Analytics" as PageKey,
              },
              {
                name: "Clean a CSV",
                icon: WandSparkles,
                color: "amber",
                page: "CSV Corrector" as PageKey,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.name}
                  onClick={() => setPage(item.page)}
                  className="quick-launch">
                  <div className={cx("stat-icon mb-3", `tone-${item.color}`)}>
                    <Icon size={18} />
                  </div>
                  <div className="text-left text-xs font-semibold text-slate-100">
                    {item.name}
                  </div>
                  <ArrowRight size={14} className="mt-2 text-slate-500" />
                </button>
              );
            })}
          </div>
        </section>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.25fr_1fr]">
        <section className="panel p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-white">Recent datasets</h2>
              <p className="mt-1 text-xs text-slate-500">
                Your latest data assets
              </p>
            </div>
            <button
              onClick={() => setPage("Datasets")}
              className="text-xs font-semibold text-indigo-300 hover:text-indigo-200">
              View all <ArrowRight size={13} className="ml-1 inline" />
            </button>
          </div>
          <DatasetTable compact datasets={datasets} />
        </section>
        <section className="panel p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-white">Recent activity</h2>
              <p className="mt-1 text-xs text-slate-500">
                Latest events in your workspace
              </p>
            </div>
            <button className="icon-button">
              <MoreHorizontal size={17} />
            </button>
          </div>
          <div className="space-y-5">
            {activity.map((item, i) => {
              const Icon = item.icon;
              return (
                <div key={i} className="flex gap-3">
                  <div className={cx("activity-icon", `tone-${item.color}`)}>
                    <Icon size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium leading-5 text-slate-200">
                      {item.title}
                    </div>
                    <div className="mt-1 text-[10px] text-slate-500">
                      {item.meta}
                    </div>
                  </div>
                  <div className="whitespace-nowrap pt-1 text-[10px] text-slate-500">
                    {item.time}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
