import sqlServer from "mssql";
import mysql from "mysql2/promise";
import { Pool as PgPool } from "pg";
import sqlite3 from "sqlite3";
import { decryptCredentials } from "./credentials.service.ts";

export interface SqlConnectionRecord {
  db_type: "postgresql" | "mysql" | "sqlite" | "sqlserver";
  host: string | null;
  port: number | null;
  database_name: string | null;
  username: string | null;
  encrypted_credentials: string | null;
  ssl_enabled: boolean;
}

export interface SqlExecutionResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
}

export async function executeExternalQuery(
  record: SqlConnectionRecord,
  sql: string,
): Promise<SqlExecutionResult> {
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
      statement_timeout: 30_000,
      max: 3,
    });
    try {
      const result = await client.query(sql);
      return {
        columns: result.fields.map((field) => field.name),
        rows: result.rows as Record<string, unknown>[],
        rowCount: result.rowCount ?? result.rows.length,
      };
    } finally {
      await client.end();
    }
  }
  if (record.db_type === "mysql") {
    const client = await mysql.createConnection({
      host: record.host ?? undefined,
      port: record.port ?? undefined,
      database: record.database_name ?? undefined,
      user: record.username ?? undefined,
      password:
        typeof credentials.password === "string"
          ? credentials.password
          : undefined,
      ssl: record.ssl_enabled ? {} : undefined,
    });
    try {
      const [rows, fields] = await client.query(sql);
      const resultRows = Array.isArray(rows)
        ? (rows as Record<string, unknown>[])
        : [];
      return {
        columns:
          (fields as { name: string }[] | undefined)?.map(
            (field) => field.name,
          ) ?? Object.keys(resultRows[0] ?? {}),
        rows: resultRows,
        rowCount: resultRows.length,
      };
    } finally {
      await client.end();
    }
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
        requestTimeout: 30_000,
      },
    });
    await client.connect();
    try {
      const result = await client.request().query(sql);
      const rows = (result.recordset ?? []) as Record<string, unknown>[];
      return {
        columns: Object.keys(rows[0] ?? {}),
        rows,
        rowCount: rows.length,
      };
    } finally {
      await client.close();
    }
  }
  if (record.db_type === "sqlite") {
    const filename =
      typeof credentials.filename === "string"
        ? credentials.filename
        : ":memory:";
    return await new Promise<SqlExecutionResult>((resolve, reject) => {
      const db = new sqlite3.Database(
        filename,
        sqlite3.OPEN_READONLY,
        (openError) => {
          if (openError) {
            reject(openError);
            return;
          }
          db.all(sql, (error, rows) => {
            db.close();
            if (error) {
              reject(error);
              return;
            }
            const resultRows = (rows ?? []) as Record<string, unknown>[];
            resolve({
              columns: Object.keys(resultRows[0] ?? {}),
              rows: resultRows,
              rowCount: resultRows.length,
            });
          });
        },
      );
    });
  }
  throw new Error("Unsupported database type");
}
