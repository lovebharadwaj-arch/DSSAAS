import {
  ArrowLeft,
  BrainCircuit,
  LoaderCircle,
  Play,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  startDLTraining,
  waitForDLTraining,
  type DLTrainingRequest,
} from "../../service/deepLearningService";
import {
  getDatasets,
  type DatasetOption,
} from "../../service/mlTrainingService";

const architectures: Record<
  DLTrainingRequest["task"],
  DLTrainingRequest["architecture"][]
> = {
  classification: ["ann_classifier"],
  regression: ["ann_regressor"],
  sequence_prediction: ["rnn", "lstm", "gru"],
  representation_learning: ["autoencoder", "conv_autoencoder"],
  text_classification: ["text_classifier", "transformer_encoder"],
};

export default function DeepLearningWorkspace({
  onBack,
}: {
  onBack: () => void;
}) {
  const token = sessionStorage.getItem("accessToken") ?? "";
  const organizationId = sessionStorage.getItem("organizationId") ?? "";

  const [datasets, setDatasets] = useState<DatasetOption[]>([]);
  const [datasetId, setDatasetId] = useState("");
  const [task, setTask] = useState<DLTrainingRequest["task"]>("classification");
  const [architecture, setArchitecture] =
    useState<DLTrainingRequest["architecture"]>("ann_classifier");
  const [targetColumn, setTargetColumn] = useState("");
  const [epochs, setEpochs] = useState(30);
  const [batchSize, setBatchSize] = useState(32);
  const [learningRate, setLearningRate] = useState(0.001);
  const [testSize, setTestSize] = useState(20);
  const [dropout, setDropout] = useState(0.2);
  const [hiddenSizes, setHiddenSizes] = useState("128,64");
  const [activation, setActivation] =
    useState<DLTrainingRequest["activation"]>("relu");
  const [optimizer, setOptimizer] =
    useState<DLTrainingRequest["optimizer"]>("adam");
  const [earlyStopping, setEarlyStopping] = useState(true);
  const [patience, setPatience] = useState(5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [trainingSummary, setTrainingSummary] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (!token || !organizationId) return;
    getDatasets(organizationId, token)
      .then((response) => {
        const raw = response as unknown;
        const list = Array.isArray(raw)
          ? raw
          : typeof raw === "object" && raw !== null && "datasets" in raw
            ? (raw as { datasets: DatasetOption[] }).datasets
            : typeof raw === "object" && raw !== null && "data" in raw
              ? (raw as { data: DatasetOption[] }).data
              : [];
        setDatasets(list);
        setDatasetId((current) => current || list[0]?.id || "");
      })
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Unable to load datasets.",
        ),
      );
  }, [token, organizationId]);

  useEffect(() => {
    const first = architectures[task][0];
    setArchitecture(first);
  }, [task]);

  const architectureLabel = useMemo(
    () =>
      architecture
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase()),
    [architecture],
  );

  async function handleTrain() {
    setError("");
    setNotice("");
    if (!datasetId) {
      setError("Select a dataset before starting training.");
      return;
    }
    if (
      ["classification", "regression"].includes(task) &&
      !targetColumn.trim()
    ) {
      setError("Enter the target column name for supervised learning.");
      return;
    }

    setLoading(true);
    try {
      const result = await startDLTraining(token, organizationId, {
        datasetId,
        targetColumn: targetColumn.trim() || undefined,
        task,
        architecture,
        epochs,
        batchSize,
        learningRate,
        testSize: testSize / 100,
        hiddenSizes: hiddenSizes
          .split(",")
          .map((value) => Number(value.trim()))
          .filter((value) => Number.isInteger(value) && value > 0),
        dropout,
        activation,
        optimizer,
        earlyStopping,
        patience,
        regularization: 0,
        sequenceLength: 7,
      });
      setNotice("Training started. Waiting for the model report…");
      const summary = await waitForDLTraining(organizationId, token, result.data.jobId);
      setTrainingSummary(summary);
      setNotice(`Training completed. Model ${String(summary.model_record_id ?? "saved")} is ready in the Model Registry.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to start Deep Learning training.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-375">
      <div className="mb-5 flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white">
          <ArrowLeft size={16} /> AI Services
        </button>
        <span className="rounded-full border border-violet-400/20 bg-violet-400/10 px-3 py-1 text-[10px] font-semibold text-violet-300">
          DEEP LEARNING STUDIO
        </span>
      </div>

      <div className="mb-6 rounded-2xl border border-slate-800 bg-slate-950/50 p-6">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-violet-400/20 bg-violet-400/10 p-3 text-violet-300">
            <BrainCircuit size={24} />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-violet-300">
              DL Workspace
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">
              Deep Learning Studio
            </h1>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)_360px]">
        <aside className="rounded-2xl border border-slate-800 bg-slate-950/40 p-4">
          <h2 className="mb-3 text-sm font-semibold text-white">
            Learning task
          </h2>
          {(Object.keys(architectures) as DLTrainingRequest["task"][]).map(
            (item) => (
              <button
                key={item}
                onClick={() => setTask(item)}
                className={`mb-2 w-full rounded-xl px-3 py-3 text-left ${task === item ? "border border-violet-400/25 bg-violet-400/10 text-violet-200" : "border border-transparent text-slate-300 hover:bg-slate-800/50"}`}>
                <span className="text-sm capitalize">
                  {item.replaceAll("_", " ")}
                </span>
              </button>
            ),
          )}
        </aside>

        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
          <h2 className="mb-4 font-semibold text-white">
            Training configuration
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-xs text-slate-400">
              Dataset
              <select
                value={datasetId}
                onChange={(event) => setDatasetId(event.target.value)}
                className="form-select mt-2 w-full">
                <option value="">Select dataset</option>
                {datasets.map((dataset) => (
                  <option key={dataset.id} value={dataset.id}>
                    {dataset.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-400">
              Architecture
              <select
                value={architecture}
                onChange={(event) =>
                  setArchitecture(
                    event.target.value as DLTrainingRequest["architecture"],
                  )
                }
                className="form-select mt-2 w-full">
                {architectures[task].map((item) => (
                  <option key={item} value={item}>
                    {item.replaceAll("_", " ").toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            {["classification", "regression"].includes(task) && (
              <label className="text-xs text-slate-400">
                Target column
                <input
                  value={targetColumn}
                  onChange={(event) => setTargetColumn(event.target.value)}
                  className="form-input mt-2 w-full"
                  placeholder="target"
                />
              </label>
            )}
            <label className="text-xs text-slate-400">
              Activation
              <select
                value={activation}
                onChange={(event) =>
                  setActivation(
                    event.target.value as DLTrainingRequest["activation"],
                  )
                }
                className="form-select mt-2 w-full">
                <option value="relu">ReLU</option>
                <option value="tanh">Tanh</option>
                <option value="gelu">GELU</option>
                <option value="sigmoid">Sigmoid</option>
              </select>
            </label>
            <label className="text-xs text-slate-400">
              Optimizer
              <select
                value={optimizer}
                onChange={(event) =>
                  setOptimizer(
                    event.target.value as DLTrainingRequest["optimizer"],
                  )
                }
                className="form-select mt-2 w-full">
                <option value="adam">Adam</option>
                <option value="adamw">AdamW</option>
                <option value="sgd">SGD</option>
                <option value="rmsprop">RMSprop</option>
              </select>
            </label>
            <label className="text-xs text-slate-400">
              Hidden sizes
              <input
                value={hiddenSizes}
                onChange={(event) => setHiddenSizes(event.target.value)}
                className="form-input mt-2 w-full"
                placeholder="128,64"
              />
            </label>
            <label className="text-xs text-slate-400">
              Epochs
              <input
                type="number"
                value={epochs}
                onChange={(event) => setEpochs(Number(event.target.value))}
                className="form-input mt-2 w-full"
              />
            </label>
            <label className="text-xs text-slate-400">
              Batch size
              <input
                type="number"
                value={batchSize}
                onChange={(event) => setBatchSize(Number(event.target.value))}
                className="form-input mt-2 w-full"
              />
            </label>
            <label className="text-xs text-slate-400">
              Learning rate
              <input
                type="number"
                step="0.0001"
                value={learningRate}
                onChange={(event) =>
                  setLearningRate(Number(event.target.value))
                }
                className="form-input mt-2 w-full"
              />
            </label>
            <label className="text-xs text-slate-400">
              Test split (%)
              <input
                type="number"
                value={testSize}
                onChange={(event) => setTestSize(Number(event.target.value))}
                className="form-input mt-2 w-full"
              />
            </label>
            <label className="text-xs text-slate-400">
              Dropout
              <input
                type="number"
                step="0.05"
                value={dropout}
                onChange={(event) => setDropout(Number(event.target.value))}
                className="form-input mt-2 w-full"
              />
            </label>
            <label className="text-xs text-slate-400">
              Early stopping patience
              <input
                type="number"
                value={patience}
                onChange={(event) => setPatience(Number(event.target.value))}
                disabled={!earlyStopping}
                className="form-input mt-2 w-full disabled:opacity-50"
              />
            </label>
          </div>
          <label className="mt-4 flex items-center gap-2 text-xs text-slate-400">
            <input
              type="checkbox"
              checked={earlyStopping}
              onChange={(event) => setEarlyStopping(event.target.checked)}
            />{" "}
            Enable early stopping
          </label>
          {error && (
            <div className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}
          {trainingSummary && (
            <div className="mt-4 rounded-xl border border-violet-400/20 bg-violet-400/10 p-3 text-xs text-violet-200">
              <p className="font-semibold">Saved model summary</p>
              <p className="mt-1 break-all">Model ID: {String(trainingSummary.model_record_id ?? "Pending")}</p>
              {typeof trainingSummary.metrics === "object" && trainingSummary.metrics && (
                <pre className="mt-2 max-h-32 overflow-auto text-[10px]">{JSON.stringify(trainingSummary.metrics, null, 2)}</pre>
              )}
            </div>
          )}
          {notice && (
            <div className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-xs text-emerald-300">
              {notice}
            </div>
          )}
          <button
            onClick={() => void handleTrain()}
            disabled={loading}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-3 text-sm font-semibold text-white hover:bg-violet-400 disabled:opacity-60">
            {loading ? (
              <LoaderCircle className="animate-spin" size={17} />
            ) : (
              <Play size={17} />
            )}{" "}
            {loading ? "Starting training…" : `Train ${architectureLabel}`}
          </button>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
          <h2 className="mb-4 font-semibold text-white">Training overview</h2>
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-slate-800 p-4">
              <p className="text-slate-500">Selected architecture</p>
              <p className="mt-1 font-semibold text-violet-200">
                {architectureLabel}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 p-4">
              <p className="text-slate-500">Task</p>
              <p className="mt-1 capitalize text-slate-200">
                {task.replaceAll("_", " ")}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 p-4">
              <p className="text-slate-500">Optimization</p>
              <p className="mt-1 text-slate-200">
                {optimizer.toUpperCase()} · LR {learningRate}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 p-4">
              <p className="text-slate-500">Split</p>
              <p className="mt-1 text-slate-200">
                {100 - testSize}% train · {testSize}% test
              </p>
            </div>
          </div>
          <div className="mt-5 flex min-h-37.5 items-center justify-center rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-500">
            <div>
              <Sparkles className="mx-auto mb-3" size={24} />
              <p>
                Training history and loss charts
                <br />
                will appear after job completion.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
