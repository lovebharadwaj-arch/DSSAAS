import type { Request, Response } from "express";
import { z } from "zod";
import { pool } from "../config/postragesql.ts";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";
import {
  decryptCredentials,
  encryptCredentials,
} from "../services/sqlAnalytics/credentials.service.ts";
import {
  analyzeSql,
  ensureReadOnlyExecution,
} from "../services/sqlAnalytics/querySafety.service.ts";
import {
  getOrganizationConnection,
  testConnection,
} from "../services/sqlAnalytics/sqlConnection.service.ts";
import { executeExternalQuery } from "../services/sqlAnalytics/sqlExecution.service.ts";
import {
  sqlPythonService,
  type PostgreSQLConnectionPayload,
} from "../services/sqlAnalytics/sqlPython.service.ts";

import { ensurePythonConnectionRegistered } from "../services/sqlAnalytics/pythonConnectionRecovery.service.ts";

const uuid = z.string().uuid();
const dbType = z.enum(["postgresql", "mysql", "sqlite", "sqlserver"]);

function identity(req: Request, res: Response) {
  const userId = (req as AuthenticatedRequest).user?.id;
  const organizationId = req.params.organizationId;

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
    return null;
  }

  if (
    typeof organizationId !== "string" ||
    !uuid.safeParse(organizationId).success
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid organization ID.",
    });
    return null;
  }

  return { userId, organizationId };
}

export async function listConnections(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;

  const result = await pool.query(
    `SELECT id, name, db_type, host, port, database_name, username, ssl_enabled,
            read_only, status, last_connected_at, last_error, created_at, updated_at
     FROM public.sql_connections
     WHERE organization_id = $1
     ORDER BY created_at DESC`,
    [i.organizationId],
  );

  res.json({ success: true, data: result.rows });
}

export async function createConnection(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;

  const schema = z.object({
    name: z.string().trim().min(2).max(150),
    db_type: dbType,
    host: z.string().trim().max(255).optional(),
    port: z.number().int().min(1).max(65535).optional(),
    database_name: z.string().trim().max(255).optional(),
    username: z.string().trim().max(255).optional(),
    password: z.string().max(4096).optional(),
    filename: z.string().trim().max(4096).optional(),
    ssl_enabled: z.boolean().optional().default(true),
    read_only: z.boolean().optional().default(true),
  });

  const parsed = schema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid connection configuration.",
      errors: parsed.error.issues,
    });
    return;
  }

  const credentialPayload: Record<string, unknown> = {};

  if (parsed.data.password) {
    credentialPayload.password = parsed.data.password;
  }

  if (parsed.data.filename) {
    credentialPayload.filename = parsed.data.filename;
  }

  let encryptedCredentials: string | null = null;

  try {
    if (Object.keys(credentialPayload).length) {
      encryptedCredentials = encryptCredentials(credentialPayload);
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Credential encryption failed.",
    });
    return;
  }

  try {
    const result = await pool.query(
      `INSERT INTO public.sql_connections
       (organization_id, created_by, name, db_type, host, port, database_name, username,
        encrypted_credentials, ssl_enabled, read_only)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id, name, db_type, host, port, database_name, username, ssl_enabled,
                 read_only, status, created_at, updated_at`,
      [
        i.organizationId,
        i.userId,
        parsed.data.name,
        parsed.data.db_type,
        parsed.data.host ?? null,
        parsed.data.port ?? null,
        parsed.data.database_name ?? null,
        parsed.data.username ?? null,
        encryptedCredentials,
        parsed.data.ssl_enabled,
        parsed.data.read_only,
      ],
    );

    res.status(201).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Create SQL connection failed:", error);

    res.status(500).json({
      success: false,
      message: "Unable to create SQL connection.",
    });
  }
}

export async function testConnectionHandler(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;

  const connectionId = String(req.params.connectionId);

  if (!uuid.safeParse(connectionId).success) {
    res.status(400).json({
      success: false,
      message: "Invalid connection ID.",
    });
    return;
  }

  const record = await getOrganizationConnection(
    i.organizationId,
    connectionId,
  );

  if (!record) {
    res.status(404).json({
      success: false,
      message: "Connection not found.",
    });
    return;
  }

  // Step 1: Test the actual database using the existing Node.js service.
  try {
    await testConnection(record);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Connection failed.";

    await pool.query(
      `UPDATE public.sql_connections
       SET status = 'failed',
           last_error = $2,
           updated_at = NOW()
       WHERE id = $1 AND organization_id = $3`,
      [record.id, message, i.organizationId],
    );

    res.status(400).json({
      success: false,
      data: { status: "failed" },
      message,
    });
    return;
  }

  // Step 2: The database is reachable. Save its connection status.
  await pool.query(
    `UPDATE public.sql_connections
     SET status = 'connected',
         last_connected_at = NOW(),
         last_error = NULL,
         updated_at = NOW()
     WHERE id = $1 AND organization_id = $2`,
    [record.id, i.organizationId],
  );

  // Step 3: Register PostgreSQL with the Python analytics service.
  // Other database types continue using their existing Node.js services.
  if (record.db_type !== "postgresql") {
    res.json({
      success: true,
      data: {
        status: "connected",
        analytics_ready: true,
        analytics_engine: "node",
        message: "Database connection successful.",
      },
    });
    return;
  }

  try {
    const credentials = record.encrypted_credentials
      ? decryptCredentials(record.encrypted_credentials)
      : {};

    const password =
      typeof credentials.password === "string" ? credentials.password : "";

    if (!record.host || !record.database_name || !record.username) {
      throw new Error(
        "PostgreSQL host, database name, and username are required for Python registration.",
      );
    }

    const payload: PostgreSQLConnectionPayload = {
      organization_id: i.organizationId,
      connection_id: record.id,
      host: record.host,
      port: record.port ?? 5432,
      database: record.database_name,
      username: record.username,
      password,
      // Match the existing Node PostgreSQL SSL behavior.
      sslmode: record.ssl_enabled ? "verify-full" : "disable",
    };

    await sqlPythonService.registerConnection(payload);

    res.json({
      success: true,
      data: {
        status: "connected",
        analytics_ready: true,
        analytics_engine: "python",
        message: "PostgreSQL connected and registered with Python analytics.",
      },
    });
  } catch (error) {
    // Do not mark the database as failed when only Python registration fails.
    console.error(
      "PostgreSQL Python analytics registration failed:",
      error instanceof Error ? error.message : "Unknown error",
    );

    res.json({
      success: true,
      data: {
        status: "connected",
        analytics_ready: false,
        analytics_engine: "python",
        message:
          "PostgreSQL is connected, but Python analytics registration failed. Retry the connection test.",
      },
    });
  }
}

export async function executeQuery(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;

  const connectionId = String(req.params.connectionId);

  if (!uuid.safeParse(connectionId).success) {
    res.status(400).json({
      success: false,
      message: "Invalid connection ID.",
    });
    return;
  }

  const parsed = z
    .object({
      sql: z.string().trim().min(1).max(100_000),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "SQL query is required.",
    });
    return;
  }

  const record = await getOrganizationConnection(
    i.organizationId,
    connectionId,
  );

  if (!record) {
    res.status(404).json({
      success: false,
      message: "Connection not found.",
    });
    return;
  }

  const analysis = analyzeSql(parsed.data.sql);
  const started = Date.now();

  // PostgreSQL queries go through the Python SQL engine.
  if (record.db_type === "postgresql") {
    try {
      // Automatically recover the Python connection if needed.
      await ensurePythonConnectionRegistered(record);

      const result = await sqlPythonService.executeQuery<{
        columns: string[];
        rows: Record<string, unknown>[];
        row_count: number;
        truncated: boolean;
        execution_time_ms: number;
      }>(connectionId, i.organizationId, {
        query: parsed.data.sql,
        parameters: {},
        max_rows: 1000,
        timeout: 30,
      });

      const duration = Date.now() - started;

      await pool.query(
        `INSERT INTO public.sql_query_executions
         (organization_id, connection_id, executed_by, sql_text,
          statement_type, status, row_count, duration_ms)
         VALUES ($1,$2,$3,$4,$5,'success',$6,$7)`,
        [
          i.organizationId,
          record.id,
          i.userId,
          parsed.data.sql,
          analysis.type,
          result.row_count,
          duration,
        ],
      );

      res.json({
        success: true,
        data: {
          ...result,
          durationMs: duration,
        },
      });
      return;
    } catch (error) {
      const duration = Date.now() - started;

      const message =
        error instanceof Error
          ? error.message
          : "PostgreSQL query execution failed.";

      await pool.query(
        `INSERT INTO public.sql_query_executions
         (organization_id, connection_id, executed_by, sql_text,
          statement_type, status, duration_ms, error_message)
         VALUES ($1,$2,$3,$4,$5,'failed',$6,$7)`,
        [
          i.organizationId,
          record.id,
          i.userId,
          parsed.data.sql,
          analysis.type,
          duration,
          message,
        ],
      );

      res.status(400).json({
        success: false,
        message,
      });
      return;
    }
  }

  // Other database types retain the existing Node.js execution path.
  const safety = ensureReadOnlyExecution(parsed.data.sql, record.read_only);

  if (!safety.allowed) {
    await pool.query(
      `INSERT INTO public.sql_query_executions
       (organization_id, connection_id, executed_by, sql_text,
        statement_type, status, error_message)
       VALUES ($1,$2,$3,$4,$5,'blocked',$6)`,
      [
        i.organizationId,
        record.id,
        i.userId,
        parsed.data.sql,
        analysis.type,
        safety.reason,
      ],
    );

    res.status(403).json({
      success: false,
      message: safety.reason,
    });
    return;
  }

  try {
    const result = await executeExternalQuery(record, parsed.data.sql);

    const duration = Date.now() - started;

    await pool.query(
      `INSERT INTO public.sql_query_executions
       (organization_id, connection_id, executed_by, sql_text,
        statement_type, status, row_count, duration_ms)
       VALUES ($1,$2,$3,$4,$5,'success',$6,$7)`,
      [
        i.organizationId,
        record.id,
        i.userId,
        parsed.data.sql,
        analysis.type,
        result.rowCount,
        duration,
      ],
    );

    res.json({
      success: true,
      data: {
        ...result,
        durationMs: duration,
      },
    });
  } catch (error) {
    const duration = Date.now() - started;

    const message =
      error instanceof Error ? error.message : "Query execution failed.";

    await pool.query(
      `INSERT INTO public.sql_query_executions
       (organization_id, connection_id, executed_by, sql_text,
        statement_type, status, duration_ms, error_message)
       VALUES ($1,$2,$3,$4,$5,'failed',$6,$7)`,
      [
        i.organizationId,
        record.id,
        i.userId,
        parsed.data.sql,
        analysis.type,
        duration,
        message,
      ],
    );

    res.status(400).json({
      success: false,
      message,
    });
  }
}

export async function listHistory(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;

  const result = await pool.query(
    `SELECT id, connection_id, sql_text, statement_type, status, row_count,
            duration_ms, error_message, created_at
     FROM public.sql_query_executions
     WHERE organization_id = $1
     ORDER BY created_at DESC
     LIMIT 100`,
    [i.organizationId],
  );

  res.json({
    success: true,
    data: result.rows,
  });
}

async function getPythonConnectionContext(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return null;

  const connectionId = String(req.params.connectionId);

  if (!uuid.safeParse(connectionId).success) {
    res.status(400).json({
      success: false,
      message: "Invalid connection ID.",
    });
    return null;
  }

  const record = await getOrganizationConnection(
    i.organizationId,
    connectionId,
  );

  if (!record) {
    res.status(404).json({
      success: false,
      message: "Connection not found.",
    });
    return null;
  }

  if (record.db_type !== "postgresql") {
    res.status(400).json({
      success: false,
      message: "Python SQL analytics currently supports PostgreSQL only.",
    });
    return null;
  }

  await ensurePythonConnectionRegistered(record);

  return {
    organizationId: i.organizationId,
    connectionId,
  };
}

function validateSchema(req: Request, res: Response) {
  const parsed = z
    .string()
    .trim()
    .min(1)
    .max(63)
    .safeParse(req.query.schema ?? "public");

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid schema name.",
    });
    return null;
  }

  return parsed.data;
}

function validateTableName(req: Request, res: Response) {
  const parsed = z
    .string()
    .trim()
    .min(1)
    .max(63)
    .safeParse(req.params.tableName);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid table name.",
    });
    return null;
  }

  return parsed.data;
}

function handlePythonError(res: Response, error: unknown) {
  console.error(
    "Python SQL analytics request failed:",
    error instanceof Error ? error.message : "Unknown error",
  );

  res.status(503).json({
    success: false,
    message: "SQL analytics service is currently unavailable.",
  });
}

export async function getSqlSchemas(req: Request, res: Response) {
  const context = await getPythonConnectionContext(req, res);
  if (!context) return;

  try {
    const data = await sqlPythonService.getSchemas(
      context.connectionId,
      context.organizationId,
    );

    res.json({ success: true, data });
  } catch (error) {
    handlePythonError(res, error);
  }
}

export async function getSqlTables(req: Request, res: Response) {
  const context = await getPythonConnectionContext(req, res);
  if (!context) return;

  const schema = validateSchema(req, res);
  if (!schema) return;

  try {
    const data = await sqlPythonService.getTables(
      context.connectionId,
      context.organizationId,
      schema,
    );

    res.json({ success: true, data });
  } catch (error) {
    handlePythonError(res, error);
  }
}

export async function getSqlTableDetails(req: Request, res: Response) {
  const context = await getPythonConnectionContext(req, res);
  if (!context) return;

  const tableName = validateTableName(req, res);
  if (!tableName) return;

  const schema = validateSchema(req, res);
  if (!schema) return;

  try {
    const data = await sqlPythonService.getTableDetails(
      context.connectionId,
      context.organizationId,
      tableName,
      schema,
    );

    res.json({ success: true, data });
  } catch (error) {
    handlePythonError(res, error);
  }
}

export async function getSqlTableProfile(req: Request, res: Response) {
  const context = await getPythonConnectionContext(req, res);
  if (!context) return;

  const tableName = validateTableName(req, res);
  if (!tableName) return;

  const schema = validateSchema(req, res);
  if (!schema) return;

  try {
    const data = await sqlPythonService.getTableProfile(
      context.connectionId,
      context.organizationId,
      tableName,
      schema,
    );

    res.json({ success: true, data });
  } catch (error) {
    handlePythonError(res, error);
  }
}

export async function aggregateSqlTable(req: Request, res: Response) {
  const context = await getPythonConnectionContext(req, res);
  if (!context) return;

  const parsed = z
    .object({
      table_name: z.string().trim().min(1).max(63),
      schema: z.string().trim().min(1).max(63).optional(),
      group_by: z.array(z.string().trim().min(1).max(63)).optional(),
      aggregations: z.array(z.unknown()).min(1),
      limit: z.number().int().min(1).max(10000).optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid aggregation request.",
      errors: parsed.error.issues,
    });
    return;
  }

  try {
    const data = await sqlPythonService.aggregate(
      context.connectionId,
      context.organizationId,
      {
        ...parsed.data,
        schema: parsed.data.schema ?? "public",
      },
    );

    res.json({ success: true, data });
  } catch (error) {
    handlePythonError(res, error);
  }
}

export async function deleteConnection(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;

  const connectionId = String(req.params.connectionId);

  if (!uuid.safeParse(connectionId).success) {
    res.status(400).json({
      success: false,
      message: "Invalid connection ID.",
    });
    return;
  }

  try {
    const result = await pool.query<{
      id: string;
      db_type: string;
    }>(
      `DELETE FROM public.sql_connections
       WHERE id = $1 AND organization_id = $2
       RETURNING id, db_type`,
      [connectionId, i.organizationId],
    );

    const deletedConnection = result.rows[0];

    if (!deletedConnection) {
      res.status(404).json({
        success: false,
        message: "Connection not found.",
      });
      return;
    }

    // Close the corresponding Python connection pool.
    if (deletedConnection.db_type === "postgresql") {
      try {
        await sqlPythonService.closeConnection(
          deletedConnection.id,
          i.organizationId,
        );
      } catch (cleanupError) {
        // The database record is already deleted.
        // Log cleanup failure without exposing credentials.
        console.error(
          "Failed to close Python SQL connection pool:",
          cleanupError instanceof Error
            ? cleanupError.message
            : "Unknown cleanup error",
        );
      }
    }

    res.json({
      success: true,
      message: "SQL connection deleted successfully.",
      connection_id: deletedConnection.id,
    });
  } catch (error) {
    console.error("SQL connection deletion failed:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete SQL connection.",
    });
  }
}
