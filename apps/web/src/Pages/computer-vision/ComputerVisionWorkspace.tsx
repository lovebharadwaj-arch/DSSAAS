import { ArrowLeft, Image, LoaderCircle, Play, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import {
  processCVImage,
  startCVTraining,
  uploadCVDataset,
  waitForCVTraining,
  type CVTrainingRequest,
} from "../../service/computerVisionService";
import {
  getDatasets,
  type DatasetOption,
} from "../../service/mlTrainingService";

const taskArchitectures: Record<CVTrainingRequest["task"], string[]> = {
  image_classification: ["cnn", "resnet", "mobilenet", "efficientnet", "vit"],
  object_detection: ["yolo", "mask_rcnn"],
  segmentation: ["unet", "mask_rcnn"],
  ocr: ["tesseract"],
  video_analysis: ["opencv_tracker", "yolo_tracker"],
};

export default function ComputerVisionWorkspace({
  onBack,
}: {
  onBack: () => void;
}) {
  const token = sessionStorage.getItem("accessToken") ?? "";
  const organizationId = sessionStorage.getItem("organizationId") ?? "";

  const [datasets, setDatasets] = useState<DatasetOption[]>([]);
  const [datasetId, setDatasetId] = useState("");
  const [task, setTask] = useState<CVTrainingRequest["task"]>(
    "image_classification",
  );
  const [architecture, setArchitecture] = useState("cnn");
  const [pretrained, setPretrained] = useState(true);
  const [epochs, setEpochs] = useState(30);
  const [batchSize, setBatchSize] = useState(16);
  const [learningRate, setLearningRate] = useState(0.001);
  const [imageSize, setImageSize] = useState(224);
  const [optimizer, setOptimizer] =
    useState<CVTrainingRequest["optimizer"]>("adam");
  const [trainSplit, setTrainSplit] = useState(80);
  const [augmentation, setAugmentation] = useState(true);
  const [datasetName, setDatasetName] = useState("CV Dataset");
  const [annotationFormat, setAnnotationFormat] = useState<
    "none" | "coco" | "yolo" | "pascal_voc"
  >("none");
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [previewFile, setPreviewFile] = useState<File | null>(null);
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

  useEffect(() => setArchitecture(taskArchitectures[task][0]), [task]);

  async function uploadDataset() {
    setError("");
    setNotice("");
    if (!uploadFiles.length) {
      setError("Select images, a video, or a ZIP CV dataset.");
      return;
    }
    setLoading(true);
    try {
      const result = await uploadCVDataset(
        token,
        organizationId,
        uploadFiles,
        datasetName,
        annotationFormat,
      );
      setNotice(result.message);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to upload CV dataset.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function processImage() {
    setError("");
    setNotice("");
    if (!previewFile) {
      setError("Select an image to process.");
      return;
    }
    setLoading(true);
    try {
      const result = await processCVImage(
        token,
        organizationId,
        previewFile,
        imageSize,
        imageSize,
      );
      setNotice(
        `Image processed at ${imageSize} × ${imageSize}. Processing ID: ${(result as unknown as { processing_id?: string }).processing_id ?? "ready"}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to process image.");
    } finally {
      setLoading(false);
    }
  }

  async function train() {
    setError("");
    setNotice("");
    if (!datasetId) {
      setError("Select a CV dataset before training.");
      return;
    }
    setLoading(true);
    try {
      const result = await startCVTraining(token, organizationId, {
        datasetId,
        task,
        architecture,
        pretrained,
        epochs,
        batchSize,
        learningRate,
        imageSize,
        optimizer,
        trainSplit: trainSplit / 100,
        augmentation,
      });
      setNotice("Training started. Waiting for the model report…");
      const summary = await waitForCVTraining(organizationId, token, result.data.jobId);
      setTrainingSummary(summary);
      setNotice(`Training completed. Model ${String(summary.model_record_id ?? "saved")} is ready in the Model Registry.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to start CV training.",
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
        <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1 text-[10px] font-semibold text-amber-300">
          COMPUTER VISION STUDIO
        </span>
      </div>

      <div className="mb-6 rounded-2xl border border-slate-800 bg-slate-950/50 p-6">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-amber-300">
            <Image size={24} />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-300">
              CV Workspace
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">
              Computer Vision Studio
            </h1>
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)_360px]">
        <aside className="rounded-2xl border border-slate-800 bg-slate-950/40 p-4">
          <h2 className="mb-3 text-sm font-semibold text-white">Vision task</h2>
          {(Object.keys(taskArchitectures) as CVTrainingRequest["task"][]).map(
            (item) => (
              <button
                key={item}
                onClick={() => setTask(item)}
                className={`mb-2 w-full rounded-xl px-3 py-3 text-left ${task === item ? "border border-amber-400/25 bg-amber-400/10 text-amber-200" : "border border-transparent text-slate-300 hover:bg-slate-800/50"}`}>
                <span className="text-sm capitalize">
                  {item.replaceAll("_", " ")}
                </span>
              </button>
            ),
          )}
        </aside>

        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
          <h2 className="mb-4 font-semibold text-white">
            Dataset and training
          </h2>

          <div className="mb-5 rounded-xl border border-slate-800 p-4">
            <h3 className="mb-3 text-xs font-semibold text-slate-300">
              Upload CV dataset
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={datasetName}
                onChange={(event) => setDatasetName(event.target.value)}
                className="form-input"
                placeholder="Dataset name"
              />
              <select
                value={annotationFormat}
                onChange={(event) =>
                  setAnnotationFormat(
                    event.target.value as typeof annotationFormat,
                  )
                }
                className="form-select">
                <option value="none">No annotations</option>
                <option value="coco">COCO</option>
                <option value="yolo">YOLO</option>
                <option value="pascal_voc">Pascal VOC</option>
              </select>
              <label className="sm:col-span-2 flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-700 p-4 text-xs text-slate-400">
                <Upload size={18} />
                <span>
                  {uploadFiles.length
                    ? `${uploadFiles.length} file(s) selected`
                    : "Choose images, video, or ZIP dataset"}
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*,.zip"
                  className="hidden"
                  onChange={(event) =>
                    setUploadFiles(Array.from(event.target.files ?? []))
                  }
                />
              </label>
            </div>
            <button
              onClick={() => void uploadDataset()}
              disabled={loading}
              className="secondary-button mt-3">
              Upload dataset
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-xs text-slate-400">
              Registered dataset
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
                onChange={(event) => setArchitecture(event.target.value)}
                className="form-select mt-2 w-full">
                {taskArchitectures[task].map((item) => (
                  <option key={item} value={item}>
                    {item.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-400">
              Optimizer
              <select
                value={optimizer}
                onChange={(event) =>
                  setOptimizer(
                    event.target.value as CVTrainingRequest["optimizer"],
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
              Image size
              <input
                type="number"
                value={imageSize}
                onChange={(event) => setImageSize(Number(event.target.value))}
                className="form-input mt-2 w-full"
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
              Training split (%)
              <input
                type="number"
                value={trainSplit}
                onChange={(event) => setTrainSplit(Number(event.target.value))}
                className="form-input mt-2 w-full"
              />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-5 text-xs text-slate-400">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={pretrained}
                onChange={(event) => setPretrained(event.target.checked)}
              />{" "}
              Transfer learning / pretrained
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={augmentation}
                onChange={(event) => setAugmentation(event.target.checked)}
              />{" "}
              Image augmentation
            </label>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}
          {trainingSummary && (
            <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-xs text-amber-200">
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
            onClick={() => void train()}
            disabled={loading}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60">
            {loading ? (
              <LoaderCircle className="animate-spin" size={17} />
            ) : (
              <Play size={17} />
            )}{" "}
            {loading ? "Starting…" : "Start CV training"}
          </button>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
          <h2 className="mb-4 font-semibold text-white">Image processing</h2>
          <label className="flex min-h-42.5 cursor-pointer items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/50 text-center text-xs text-slate-500">
            <span>
              {previewFile
                ? previewFile.name
                : "Choose an image for preprocessing"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) =>
                  setPreviewFile(event.target.files?.[0] ?? null)
                }
              />
            </span>
          </label>
          {previewFile && (
            <button
              onClick={() => void processImage()}
              disabled={loading}
              className="secondary-button mt-4 w-full">
              Process image
            </button>
          )}

          <div className="mt-5 space-y-3 text-xs">
            <div className="rounded-xl border border-slate-800 p-4">
              <p className="text-slate-500">Task</p>
              <p className="mt-1 capitalize text-slate-200">
                {task.replaceAll("_", " ")}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 p-4">
              <p className="text-slate-500">Model family</p>
              <p className="mt-1 uppercase text-amber-200">{architecture}</p>
            </div>
            <div className="rounded-xl border border-slate-800 p-4">
              <p className="text-slate-500">Training split</p>
              <p className="mt-1 text-slate-200">
                {trainSplit}% train · {100 - trainSplit}% validation
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
