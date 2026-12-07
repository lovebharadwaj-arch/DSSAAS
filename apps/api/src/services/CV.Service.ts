const ML_SERVICE_URL = process.env.ML_SERVICE_URL ?? "http://127.0.0.1:8000";

async function cvPost(endpoint: string, input: object) {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    Number(process.env.ML_SERVICE_TIMEOUT_MS ?? 300000),
  );
  try {
    const response = await fetch(`${ML_SERVICE_URL}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(
        typeof result?.detail === "string"
          ? result.detail
          : `Computer Vision service failed with status ${response.status}.`,
      );
    }
    return result;
  } finally {
    clearTimeout(timeout);
  }
}

async function cvGet(endpoint: string) {
  const response = await fetch(`${ML_SERVICE_URL}${endpoint}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      typeof result?.detail === "string"
        ? result.detail
        : `Computer Vision service failed with status ${response.status}.`,
    );
  return result;
}

export function getCVAlgorithms() {
  return cvGet("/computer-vision/algorithms");
}

export function validateCVDataset(
  datasetPath: string,
  annotationFormat: "none" | "coco" | "yolo" | "pascal_voc",
) {
  return cvPost("/computer-vision/datasets/validate", {
    dataset_path: datasetPath,
    annotation_format: annotationFormat,
  });
}

export function processCVImage(
  imagePath: string,
  width = 224,
  height = 224,
  normalize = true,
) {
  return cvPost("/computer-vision/process-image", {
    image_path: imagePath,
    width,
    height,
    normalize,
  });
}

export function trainCVModel(input: object) {
  return cvPost("/computer-vision/train", input);
}

export function predictCVModel(modelId: string, imagePath: string) {
  return cvPost("/computer-vision/predict", {
    model_id: modelId,
    image_path: imagePath,
  });
}

export function batchPredictCVModel(modelId: string, imagePaths: string[]) {
  return cvPost("/computer-vision/predict/batch", {
    model_id: modelId,
    image_paths: imagePaths,
  });
}
