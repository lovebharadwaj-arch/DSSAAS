const ML_SERVICE_URL = process.env.ML_SERVICE_URL ?? "http://127.0.0.1:8000";

async function callDLService(endpoint: string, input: object) {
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
      const message =
        typeof result?.detail === "string"
          ? result.detail
          : typeof result?.message === "string"
            ? result.message
            : `Deep Learning service failed with status ${response.status}.`;
      throw new Error(message);
    }
    return result;
  } finally {
    clearTimeout(timeout);
  }
}

async function getDLService(endpoint: string) {
  const response = await fetch(`${ML_SERVICE_URL}${endpoint}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      typeof result?.detail === "string"
        ? result.detail
        : `Deep Learning service failed with status ${response.status}.`,
    );
  }
  return result;
}

export interface DLTrainingInput {
  rows: Record<string, unknown>[];
  target_column?: string;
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
  epochs?: number;
  batch_size?: number;
  learning_rate?: number;
  test_size?: number;
  hidden_sizes?: number[];
  dropout?: number;
  activation?: "relu" | "tanh" | "gelu" | "sigmoid" | "softmax";
  optimizer?: "adam" | "sgd" | "adamw" | "rmsprop";
  early_stopping?: boolean;
  patience?: number;
  regularization?: number;
  sequence_length?: number;
  source_model_id?: string;
}

export function getDeepLearningAlgorithms() {
  return getDLService("/deep-learning/algorithms");
}

export function trainDeepLearningModel(input: DLTrainingInput) {
  return callDLService("/deep-learning/train", input);
}

export function retrainDeepLearningModel(
  input: DLTrainingInput & { source_model_id: string },
) {
  return callDLService("/deep-learning/retrain", input);
}

export function predictDeepLearningModel(
  modelId: string,
  inputData: Record<string, unknown>,
) {
  return callDLService("/deep-learning/predict", {
    model_id: modelId,
    input_data: inputData,
  });
}
