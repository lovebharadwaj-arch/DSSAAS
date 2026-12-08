import { decryptCredentials } from "./credentials.service.ts";

import {
  sqlPythonService,
  type PostgreSQLConnectionPayload,
} from "./sqlPython.service.ts";

import type { ConnectionRecord } from "./sqlConnection.service.ts";

export async function ensurePythonConnectionRegistered(
  record: ConnectionRecord,
): Promise<void> {
  if (record.db_type !== "postgresql") {
    throw new Error("Python SQL service supports PostgreSQL connections only");
  }

  if (!record.encrypted_credentials) {
    throw new Error("PostgreSQL connection credentials are missing");
  }

  const credentials = decryptCredentials(record.encrypted_credentials);

  const password = credentials.password;

  if (typeof password !== "string" || !password) {
    throw new Error("PostgreSQL password is missing");
  }

  if (
    !record.host ||
    !record.database_name ||
    !record.username ||
    !record.port
  ) {
    throw new Error("PostgreSQL connection configuration is incomplete");
  }

  const payload: PostgreSQLConnectionPayload = {
    organization_id: record.organization_id,
    connection_id: record.id,
    host: record.host,
    port: record.port,
    database: record.database_name,
    username: record.username,
    password,
    sslmode: record.ssl_enabled ? "verify-full" : "disable",
  };

  await sqlPythonService.ensureConnection(payload);
}
