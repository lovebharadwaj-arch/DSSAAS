const SQL_SERVICE_URL = process.env.SQL_SERVICE_URL ?? "http://127.0.0.1:8000";

const SQL_SERVICE_TIMEOUT = Number(process.env.SQL_SERVICE_TIMEOUT ?? 120000);

interface SQLServiceOptions {
  method?: "GET" | "POST" | "DELETE";
  body?: object;
  query?: Record<string, string | number | boolean | undefined>;
}

export interface PostgreSQLConnectionPayload {
  organization_id: string;
  connection_id: string;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  sslmode:
    | "disable"
    | "allow"
    | "prefer"
    | "require"
    | "verify-ca"
    | "verify-full";
}

async function sqlServiceRequest<T>(
  path: string,
  options: SQLServiceOptions = {},
): Promise<T> {
  const url = new URL(path, SQL_SERVICE_URL);

  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  const controller = new AbortController();

  const timeout = setTimeout(() => controller.abort(), SQL_SERVICE_TIMEOUT);

  try {
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      signal: controller.signal,
    });

    const responseText = await response.text();

    let data: unknown = {};

    if (responseText) {
      try {
        data = JSON.parse(responseText);
      } catch {
        data = { detail: responseText };
      }
    }

    if (!response.ok) {
      const detail =
        typeof data === "object" && data !== null && "detail" in data
          ? String(data.detail)
          : `Python SQL service returned HTTP ${response.status}`;

      throw new Error(detail);
    }

    return data as T;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Python SQL service request timed out");
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export const sqlPythonService = {
  testConnection<T>(payload: PostgreSQLConnectionPayload) {
    return sqlServiceRequest<T>("/sql/connections/test", {
      method: "POST",
      body: payload,
    });
  },

  registerConnection<T>(payload: PostgreSQLConnectionPayload) {
    return sqlServiceRequest<T>("/sql/connections/register", {
      method: "POST",
      body: payload,
    });
  },

  closeConnection<T>(connectionId: string, organizationId: string) {
    return sqlServiceRequest<T>(
      `/sql/connections/${encodeURIComponent(connectionId)}`,
      {
        method: "DELETE",
        query: { organization_id: organizationId },
      },
    );
  },

  closeOrganizationConnections: (organizationId: string) =>
    sqlServiceRequest<{
      success: boolean;
      organization_id: string;
      message: string;
    }>(`/sql/organizations/${encodeURIComponent(organizationId)}/connections`, {
      method: "DELETE",
    }),

  executeQuery<T>(
    connectionId: string,
    organizationId: string,
    payload: Record<string, unknown>,
  ) {
    return sqlServiceRequest<T>(
      `/sql/connections/${encodeURIComponent(connectionId)}/query`,
      {
        method: "POST",
        query: { organization_id: organizationId },
        body: payload,
      },
    );
  },

  getSchemas<T>(connectionId: string, organizationId: string) {
    return sqlServiceRequest<T>(
      `/sql/connections/${encodeURIComponent(connectionId)}/schemas`,
      {
        query: { organization_id: organizationId },
      },
    );
  },

  getTables<T>(
    connectionId: string,
    organizationId: string,
    schema = "public",
  ) {
    return sqlServiceRequest<T>(
      `/sql/connections/${encodeURIComponent(connectionId)}/tables`,
      {
        query: {
          organization_id: organizationId,
          schema,
        },
      },
    );
  },

  getTableDetails<T>(
    connectionId: string,
    organizationId: string,
    tableName: string,
    schema = "public",
  ) {
    return sqlServiceRequest<T>(
      `/sql/connections/${encodeURIComponent(connectionId)}/tables/${encodeURIComponent(tableName)}`,
      {
        query: {
          organization_id: organizationId,
          schema,
        },
      },
    );
  },

  ensureConnection: (payload: PostgreSQLConnectionPayload) =>
    sqlServiceRequest<{
      success: boolean;
      connection_id: string;
      already_registered: boolean;
      message: string;
    }>("/sql/connections/ensure", {
      method: "POST",
      body: payload,
    }),

  getTableProfile<T>(
    connectionId: string,
    organizationId: string,
    tableName: string,
    schema = "public",
  ) {
    return sqlServiceRequest<T>(
      `/sql/connections/${encodeURIComponent(connectionId)}/tables/${encodeURIComponent(tableName)}/profile`,
      {
        query: {
          organization_id: organizationId,
          schema,
        },
      },
    );
  },

  aggregate<T>(
    connectionId: string,
    organizationId: string,
    payload: Record<string, unknown>,
  ) {
    return sqlServiceRequest<T>(
      `/sql/connections/${encodeURIComponent(connectionId)}/aggregate`,
      {
        method: "POST",
        query: { organization_id: organizationId },
        body: payload,
      },
    );
  },
};
