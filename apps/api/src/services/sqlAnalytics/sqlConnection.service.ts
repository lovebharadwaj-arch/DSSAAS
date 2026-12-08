import sqlServer from "mssql";
import mysql, { type Pool as MySqlPool } from "mysql2/promise";
import { Pool as PgPool } from "pg";
import sqlite3 from "sqlite3";
import { pool } from "../../config/postragesql.ts";
import { decryptCredentials } from "./credentials.service.ts";

export type SqlDbType = "postgresql" | "mysql" | "sqlite" | "sqlserver";

export interface ConnectionRecord {
  id: string;
  organization_id: string;
  db_type: SqlDbType;
  host: string | null;
  port: number | null;
  database_name: string | null;
  username: string | null;
  encrypted_credentials: string | null;
  ssl_enabled: boolean;
  read_only: boolean;
}

export async function getOrganizationConnection(
  organizationId: string,
  connectionId: string,
): Promise<ConnectionRecord | undefined> {
  const result = await pool.query<ConnectionRecord>(
    `SELECT id, organization_id, db_type, host, port, database_name, username,
            encrypted_credentials, ssl_enabled, read_only
     FROM public.sql_connections
     WHERE organization_id = $1 AND id = $2
     LIMIT 1`,
    [organizationId, connectionId],
  );
  return result.rows[0];
}

export async function testConnection(record: ConnectionRecord): Promise<void> {
  const credentials = record.encrypted_credentials
    ? decryptCredentials(record.encrypted_credentials)
    : {};
  if (record.db_type === "postgresql") {
    const client = new PgPool({
      host: record.host ?? undefined,
      port: record.port ?? undefined,
      database: record.database_name ?? undefined,
      user: record.username ?? undefined,
      password:
        typeof credentials.password === "string"
          ? credentials.password
          : undefined,
      ssl: record.ssl_enabled ? { rejectUnauthorized: true } : false,
      statement_timeout: 10_000,
      max: 2,
    });
    try {
      await client.query("SELECT 1");
    } finally {
      await client.end();
    }
    return;
  }
  if (record.db_type === "mysql") {
    const client: MySqlPool = mysql.createPool({
      host: record.host ?? undefined,
      port: record.port ?? undefined,
      database: record.database_name ?? undefined,
      user: record.username ?? undefined,
      password:
        typeof credentials.password === "string"
          ? credentials.password
          : undefined,
      ssl: record.ssl_enabled ? {} : undefined,
      connectionLimit: 2,
    });
    try {
      await client.query("SELECT 1");
    } finally {
      await client.end();
    }
    return;
  }
  if (!record.host) {
    throw new Error("SQL Server host is required");
  }

  if (record.db_type === "sqlserver") {
    const client = new sqlServer.ConnectionPool({
      server: record.host,
      port: record.port ?? undefined,
      database: record.database_name ?? undefined,
      user: record.username ?? undefined,
      password:
        typeof credentials.password === "string"
          ? credentials.password
          : undefined,
      options: {
        encrypt: record.ssl_enabled,
        trustServerCertificate: false,
        requestTimeout: 10_000,
      },
      pool: { max: 2, min: 0 },
    });
    try {
      await client.connect();
      await client.request().query("SELECT 1");
    } finally {
      await client.close();
    }
    return;
  }
  if (record.db_type === "sqlite") {
    const filename =
      typeof credentials.filename === "string"
        ? credentials.filename
        : ":memory:";
    await new Promise<void>((resolve, reject) => {
      const db = new sqlite3.Database(filename, (error) =>
        error ? reject(error) : resolve(),
      );
      db.close();
    });
    return;
  }
  throw new Error("Unsupported database type");
}
