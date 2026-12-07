import { apiRequest } from "../lib/api";

export interface DLTrainingRequest {
  datasetId: string;
  targetColumn?: string;
  task:
    | "classification"
    | "regression"
    | "sequence_prediction"
    | "representation_learning"
    | "text_classification";
  architecture:
    | "ann_classifier"
    | "ann_regressor"
    | "autoencoder"
    | "cnn_classifier"
    | "conv_autoencoder"
    | "rnn"
    | "lstm"
    | "gru"
    | "text_classifier"
    | "transformer_encoder";
  epochs: number;
  batchSize: number;
  learningRate: number;
  testSize: number;
  hiddenSizes: number[];
  dropout: number;
  activation: "relu" | "tanh" | "gelu" | "sigmoid" | "softmax";
  optimizer: "adam" | "sgd" | "adamw" | "rmsprop";
  earlyStopping: boolean;
  patience: number;
  regularization: number;
  sequenceLength: number;
  sourceModelId?: string;
}

export function getDLAlgorithms(token: string, organizationId: string) {
  return apiRequest<{ success: boolean; algorithms: Record<string, unknown> }>(
    `/organizations/${encodeURIComponent(organizationId)}/deep-learning/algorithms`,
    token,
  );
}

export function startDLTraining(
  token: string,
  organizationId: string,
  input: DLTrainingRequest,
) {
  return apiRequest<{
    success: boolean;
    message: string;
    data: { jobId: string; status: string };
  }>(
    `/organizations/${encodeURIComponent(organizationId)}/deep-learning/train`,
    token,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function predictDLModel(
  token: string,
  organizationId: string,
  modelId: string,
  inputData: Record<string, unknown>,
) {
  return apiRequest<{ success: boolean; result?: unknown }>(
    `/organizations/${encodeURIComponent(organizationId)}/deep-learning/predict`,
    token,
    { method: "POST", body: JSON.stringify({ modelId, inputData }) },
  );
}


export async function waitForDLTraining(organizationId: string, token: string, jobId: string, timeoutMs = 15 * 60 * 1000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const result = await apiRequest<{ success?: boolean; jobs: Array<{ id: string; status: string; result_summary?: Record<string, unknown>; error_message?: string | null }> }>(
      `/organizations/${encodeURIComponent(organizationId)}/models/jobs`, token,
    );
    const job = result.jobs?.find((item) => item.id === jobId);
    if (!job) throw new Error("Training job could not be found.");
    if (job.status === "failed") throw new Error(job.error_message || "Deep Learning training failed.");
    if (job.status === "cancelled") throw new Error("Deep Learning training was cancelled.");
    if (job.status === "completed") return job.result_summary ?? {};
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error("Deep Learning training timed out. Check training history.");
}
