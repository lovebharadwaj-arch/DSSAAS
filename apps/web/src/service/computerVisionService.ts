import { apiRequest } from "../lib/api";

export interface CVTrainingRequest {
  datasetId: string;
  task:
    | "image_classification"
    | "object_detection"
    | "segmentation"
    | "ocr"
    | "video_analysis";
  architecture: string;
  pretrained: boolean;
  epochs: number;
  batchSize: number;
  learningRate: number;
  imageSize: number;
  optimizer: "adam" | "adamw" | "sgd" | "rmsprop";
  trainSplit: number;
  augmentation: boolean;
}

export function getCVAlgorithms(token: string, organizationId: string) {
  return apiRequest<{ success: boolean; algorithms: Record<string, unknown> }>(
    `/organizations/${encodeURIComponent(organizationId)}/computer-vision/algorithms`,
    token,
  );
}

export function startCVTraining(
  token: string,
  organizationId: string,
  input: CVTrainingRequest,
) {
  return apiRequest<{
    success: boolean;
    message: string;
    data: { jobId: string; status: string };
  }>(
    `/organizations/${encodeURIComponent(organizationId)}/computer-vision/train`,
    token,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function processCVImage(
  token: string,
  organizationId: string,
  file: File,
  width = 224,
  height = 224,
) {
  const form = new FormData();
  form.append("file", file);
  form.append("width", String(width));
  form.append("height", String(height));
  form.append("normalize", "true");
  return apiRequest<{ success: boolean }>(
    `/organizations/${encodeURIComponent(organizationId)}/computer-vision/process-image`,
    token,
    { method: "POST", body: form },
  );
}

export function uploadCVDataset(
  token: string,
  organizationId: string,
  files: File[],
  name: string,
  annotationFormat: "none" | "coco" | "yolo" | "pascal_voc",
) {
  const form = new FormData();
  files.forEach((file) => form.append("files", file));
  form.append("name", name);
  form.append("annotationFormat", annotationFormat);
  return apiRequest<{ success: boolean; message: string; data: unknown }>(
    `/organizations/${encodeURIComponent(organizationId)}/computer-vision/datasets/upload`,
    token,
    { method: "POST", body: form },
  );
}


export async function waitForCVTraining(organizationId: string, token: string, jobId: string, timeoutMs = 15 * 60 * 1000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const result = await apiRequest<{ success?: boolean; jobs: Array<{ id: string; status: string; result_summary?: Record<string, unknown>; error_message?: string | null }> }>(
      `/organizations/${encodeURIComponent(organizationId)}/models/jobs`, token,
    );
    const job = result.jobs?.find((item) => item.id === jobId);
    if (!job) throw new Error("Training job could not be found.");
    if (job.status === "failed") throw new Error(job.error_message || "Computer Vision training failed.");
    if (job.status === "cancelled") throw new Error("Computer Vision training was cancelled.");
    if (job.status === "completed") return job.result_summary ?? {};
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error("Computer Vision training timed out. Check training history.");
}
