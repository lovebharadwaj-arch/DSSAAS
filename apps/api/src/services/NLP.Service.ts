const ML_SERVICE_URL = process.env.ML_SERVICE_URL ?? "http://127.0.0.1:8000";

export async function callPythonNLP(
  endpoint: string,
  input: object,
): Promise<any> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    Number(process.env.ML_SERVICE_TIMEOUT_MS ?? 120000),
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
            : `Python NLP service failed with status ${response.status}.`;
      throw new Error(message);
    }
    return result;
  } finally {
    clearTimeout(timeout);
  }
}
