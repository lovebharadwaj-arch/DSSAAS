import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Filter,
  History,
  LoaderCircle,
  MoreHorizontal,
  Search,
} from "lucide-react";
import React, { useMemo, useState } from "react";

import {
  downloadDatasetVersion,
  listDatasetVersions,
  type DatasetRecord,
  type DatasetVersion,
} from "../../service/datasetService";

function cx(...values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(" ");
}

const palette = ["blue", "violet", "emerald", "amber", "pink", "sky"] as const;

function formatStorage(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function DatasetTable({
  compact = false,
  filter = "",
  datasets = [],
  loading = false,
  onRefresh,
}: {
  compact?: boolean;
  filter?: string;
  datasets?: DatasetRecord[];
  loading?: boolean;
  onRefresh?: () => void | Promise<void>;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState(filter);
  const [expandedDataset, setExpandedDataset] = useState<string | null>(null);
  const [versions, setVersions] = useState<Record<string, DatasetVersion[]>>(
    {},
  );
  const [downloadingVersion, setDownloadingVersion] = useState<string | null>(
    null,
  );

  const [downloadErrors, setDownloadErrors] = useState<Record<string, string>>(
    {},
  );

  const [versionLoading, setVersionLoading] = useState<string | null>(null);
  const [versionErrors, setVersionErrors] = useState<Record<string, string>>(
    {},
  );

  const organizationId = sessionStorage.getItem("organizationId") ?? "";
  const token =
    localStorage.getItem("auth_token") ??
    sessionStorage.getItem("accessToken") ??
    "";

  const data = useMemo(() => {
    const filtered = datasets.filter((dataset) => {
      const name = dataset.name ?? "";
      const fileName = dataset.original_filename ?? "";

      return `${name} ${fileName}`.toLowerCase().includes(query.toLowerCase());
    });

    return filtered.map((dataset, index) => ({
      id: dataset.id,
      name: dataset.name ?? "Untitled dataset",
      file: dataset.original_filename ?? "Unknown file",
      rows: Number(dataset.row_count ?? 0),
      cols: Number(dataset.column_count ?? 0),
      status: dataset.status === "deleted" ? "Archived" : "Ready",
      updated: dataset.updated_at
        ? new Date(dataset.updated_at).toLocaleDateString()
        : "Recently",
      color: palette[index % palette.length],
    }));
  }, [datasets, query]);

  async function toggleVersionHistory(datasetId: string) {
    if (expandedDataset === datasetId) {
      setExpandedDataset(null);
      return;
    }

    setExpandedDataset(datasetId);

    if (versions[datasetId]) return;

    setVersionLoading(datasetId);
    setVersionErrors((current) => ({
      ...current,
      [datasetId]: "",
    }));

    try {
      const result = await listDatasetVersions(
        token,
        organizationId,
        datasetId,
      );

      setVersions((current) => ({
        ...current,
        [datasetId]: result,
      }));
    } catch (error) {
      setVersionErrors((current) => ({
        ...current,
        [datasetId]:
          error instanceof Error
            ? error.message
            : "Unable to load version history.",
      }));
    } finally {
      setVersionLoading(null);
    }
  }

  async function handleDownloadVersion(datasetId: string, versionId: string) {
    if (!token || !organizationId) {
      setDownloadErrors((current) => ({
        ...current,
        [versionId]: "Authentication information is missing.",
      }));
      return;
    }

    setDownloadingVersion(versionId);

    setDownloadErrors((current) => ({
      ...current,
      [versionId]: "",
    }));

    try {
      await downloadDatasetVersion(token, organizationId, datasetId, versionId);
    } catch (error) {
      setDownloadErrors((current) => ({
        ...current,
        [versionId]:
          error instanceof Error
            ? error.message
            : "Unable to download dataset version.",
      }));
    } finally {
      setDownloadingVersion(null);
    }
  }

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="field-search">
          <Search size={15} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search datasets..."
            aria-label="Search datasets"
          />
        </label>

        {!compact && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => onRefresh?.()}>
            <Filter size={14} /> Refresh <ChevronDown size={13} />
          </button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={
                    selected.length > 0 && selected.length === data.length
                  }
                  onChange={(event) =>
                    setSelected(
                      event.target.checked ? data.map((item) => item.id) : [],
                    )
                  }
                />
              </th>
              <th>Dataset</th>
              <th>Rows</th>
              <th>Columns</th>
              <th>Status</th>
              <th>Updated</th>
              <th scope="col">Versions</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>

          <tbody>
            {data.map((dataset) => {
              const isExpanded = expandedDataset === dataset.id;
              const datasetVersions = versions[dataset.id] ?? [];

              return (
                <React.Fragment key={dataset.id}>
                  <tr key={dataset.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${dataset.name}`}
                        checked={selected.includes(dataset.id)}
                        onChange={(event) =>
                          setSelected((current) =>
                            event.target.checked
                              ? [...current, dataset.id]
                              : current.filter((id) => id !== dataset.id),
                          )
                        }
                      />
                    </td>

                    <td>
                      <div className="flex items-center gap-3">
                        <div
                          className={cx("file-icon", `tone-${dataset.color}`)}>
                          <FileSpreadsheet size={17} />
                        </div>

                        <div>
                          <div className="text-xs font-semibold text-slate-100">
                            {dataset.name}
                          </div>
                          <div className="mt-1 text-[10px] text-slate-500">
                            {dataset.file}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="tabular-nums">
                      {new Intl.NumberFormat("en-US").format(dataset.rows)}
                    </td>

                    <td>{dataset.cols}</td>

                    <td>
                      <span
                        className={cx(
                          "status-pill",
                          dataset.status === "Ready"
                            ? "status-ready"
                            : "status-processing",
                        )}>
                        <span className="status-dot" />
                        {dataset.status}
                      </span>
                    </td>

                    <td className="whitespace-nowrap">{dataset.updated}</td>

                    <td>
                      <button
                        type="button"
                        onClick={() => toggleVersionHistory(dataset.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 transition hover:border-violet-500 hover:text-white">
                        <History size={14} />
                        History
                        {isExpanded ? (
                          <ChevronUp size={13} />
                        ) : (
                          <ChevronDown size={13} />
                        )}
                      </button>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`More actions for ${dataset.name}`}>
                        <MoreHorizontal size={16} />
                      </button>
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr key={`${dataset.id}-versions`}>
                      <td colSpan={8} className="bg-slate-950/50 p-0">
                        <div className="space-y-3 p-4 sm:p-5">
                          <div className="flex items-center gap-2">
                            <History size={16} className="text-violet-400" />
                            <h3 className="text-sm font-semibold text-white">
                              Version history
                            </h3>
                          </div>

                          {versionLoading === dataset.id && (
                            <div className="flex items-center gap-2 py-4 text-xs text-slate-400">
                              <LoaderCircle
                                size={15}
                                className="animate-spin"
                              />
                              Loading versions...
                            </div>
                          )}

                          {versionErrors[dataset.id] && (
                            <div className="flex items-center gap-2 text-xs text-rose-400">
                              <AlertCircle size={15} />
                              {versionErrors[dataset.id]}
                            </div>
                          )}

                          {!versionLoading &&
                            !versionErrors[dataset.id] &&
                            datasetVersions.length === 0 && (
                              <p className="py-3 text-xs text-slate-500">
                                No cleaned versions have been saved yet.
                              </p>
                            )}

                          {datasetVersions.map((version, index) => (
                            <div
                              key={version.id}
                              className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                              <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-sm font-bold text-violet-300">
                                  v{version.version_number}
                                </div>

                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold text-white">
                                      Version {version.version_number}
                                    </span>

                                    {index === 0 && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-400">
                                        <CheckCircle2 size={11} />
                                        Latest
                                      </span>
                                    )}
                                  </div>

                                  <p className="mt-1 text-xs text-slate-500">
                                    {new Date(
                                      version.created_at,
                                    ).toLocaleString()}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-col gap-3 sm:items-end">
                                <div className="flex flex-wrap gap-4 text-xs text-slate-400">
                                  <span>
                                    {Number(
                                      version.schema_snapshot?.rowCount ?? 0,
                                    ).toLocaleString()}{" "}
                                    rows
                                  </span>

                                  <span>
                                    {version.schema_snapshot?.columns?.length ??
                                      0}{" "}
                                    columns
                                  </span>

                                  <span>
                                    {formatStorage(
                                      Number(version.file_size_bytes ?? 0),
                                    )}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  disabled={downloadingVersion === version.id}
                                  onClick={() =>
                                    handleDownloadVersion(
                                      dataset.id,
                                      version.id,
                                    )
                                  }
                                  className="inline-flex items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-xs font-medium text-violet-300 transition hover:bg-violet-500/20 disabled:cursor-not-allowed disabled:opacity-50">
                                  {downloadingVersion === version.id ? (
                                    <>
                                      <LoaderCircle
                                        size={14}
                                        className="animate-spin"
                                      />
                                      Downloading...
                                    </>
                                  ) : (
                                    <>
                                      <Download size={14} />
                                      Download CSV
                                    </>
                                  )}
                                </button>

                                {downloadErrors[version.id] && (
                                  <p className="text-xs text-rose-400">
                                    {downloadErrors[version.id]}
                                  </p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>

        {!loading && data.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            No datasets match your search.
          </div>
        )}

        {loading && (
          <div className="p-8 text-center text-sm text-slate-400">
            Loading datasets...
          </div>
        )}
      </div>

      {!compact && (
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-800 pt-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Showing {data.length} of {datasets.length} datasets
          </span>

          <div className="flex items-center gap-2">
            <button type="button" className="pagination-button">
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              className="pagination-button pagination-active">
              1
            </button>
            <button type="button" className="pagination-button">
              2
            </button>
            <button type="button" className="pagination-button">
              3
            </button>
            <button type="button" className="pagination-button">
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
