import type { Request, Response } from "express";
import { z } from "zod";
import { pool } from "../config/postragesql.ts";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";
import { encryptCredentials } from "../services/sqlAnalytics/credentials.service.ts";
import {
  analyzeSql,
  ensureReadOnlyExecution,
} from "../services/sqlAnalytics/querySafety.service.ts";
import {
  getOrganizationConnection,
  testConnection,
} from "../services/sqlAnalytics/sqlConnection.service.ts";
import { executeExternalQuery } from "../services/sqlAnalytics/sqlExecution.service.ts";

const uuid = z.string().uuid();
const dbType = z.enum(["postgresql", "mysql", "sqlite", "sqlserver"]);

function identity(req: Request, res: Response) {
  const userId = (req as AuthenticatedRequest).user?.id;
  const organizationId = req.params.organizationId;
  if (!userId) {
    res
      .status(401)
      .json({ success: false, message: "Authentication required." });
    return null;
  }
  if (
    typeof organizationId !== "string" ||
    !uuid.safeParse(organizationId).success
  ) {
    res
      .status(400)
      .json({ success: false, message: "Invalid organization ID." });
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
     FROM public.sql_connections WHERE organization_id = $1 ORDER BY created_at DESC`,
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
    res
      .status(400)
      .json({
        success: false,
        message: "Invalid connection configuration.",
        errors: parsed.error.issues,
      });
    return;
  }
  const credentialPayload: Record<string, unknown> = {};
  if (parsed.data.password) credentialPayload.password = parsed.data.password;
  if (parsed.data.filename) credentialPayload.filename = parsed.data.filename;
  let encryptedCredentials: string | null = null;
  try {
    if (Object.keys(credentialPayload).length)
      encryptedCredentials = encryptCredentials(credentialPayload);
  } catch (error) {
    res
      .status(500)
      .json({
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
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Create SQL connection failed:", error);
    res
      .status(500)
      .json({ success: false, message: "Unable to create SQL connection." });
  }
}

export async function testConnectionHandler(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;
  if (!uuid.safeParse(req.params.connectionId).success) {
    res.status(400).json({ success: false, message: "Invalid connection ID." });
    return;
  }
  const record = await getOrganizationConnection(
    i.organizationId,
    String(req.params.connectionId),
  );
  if (!record) {
    res.status(404).json({ success: false, message: "Connection not found." });
    return;
  }
  try {
    await testConnection(record);
    await pool.query(
      `UPDATE public.sql_connections SET status='connected', last_connected_at=NOW(), last_error=NULL, updated_at=NOW() WHERE id=$1`,
      [record.id],
    );
    res.json({
      success: true,
      data: { status: "connected", message: "Connection successful." },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Connection failed.";
    await pool.query(
      `UPDATE public.sql_connections SET status='failed', last_error=$2, updated_at=NOW() WHERE id=$1`,
      [record.id, message],
    );
    res
      .status(400)
      .json({ success: false, data: { status: "failed" }, message });
  }
}

export async function executeQuery(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;
  if (!uuid.safeParse(req.params.connectionId).success) {
    res.status(400).json({ success: false, message: "Invalid connection ID." });
    return;
  }
  const parsed = z
    .object({ sql: z.string().trim().min(1).max(100_000) })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "SQL query is required." });
    return;
  }
  const record = await getOrganizationConnection(
    i.organizationId,
    String(req.params.connectionId),
  );
  if (!record) {
    res.status(404).json({ success: false, message: "Connection not found." });
    return;
  }
  const safety = ensureReadOnlyExecution(parsed.data.sql, record.read_only);
  const analysis = analyzeSql(parsed.data.sql);
  if (!safety.allowed) {
    await pool.query(
      `INSERT INTO public.sql_query_executions (organization_id, connection_id, executed_by, sql_text, statement_type, status, error_message) VALUES ($1,$2,$3,$4,$5,'blocked',$6)`,
      [
        i.organizationId,
        record.id,
        i.userId,
        parsed.data.sql,
        analysis.type,
        safety.reason,
      ],
    );
    res.status(403).json({ success: false, message: safety.reason });
    return;
  }
  const started = Date.now();
  try {
    const result = await executeExternalQuery(record, parsed.data.sql);
    const duration = Date.now() - started;
    await pool.query(
      `INSERT INTO public.sql_query_executions (organization_id, connection_id, executed_by, sql_text, statement_type, status, row_count, duration_ms) VALUES ($1,$2,$3,$4,$5,'success',$6,$7)`,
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
    res.json({ success: true, data: { ...result, durationMs: duration } });
  } catch (error) {
    const duration = Date.now() - started;
    const message =
      error instanceof Error ? error.message : "Query execution failed.";
    await pool.query(
      `INSERT INTO public.sql_query_executions (organization_id, connection_id, executed_by, sql_text, statement_type, status, duration_ms, error_message) VALUES ($1,$2,$3,$4,$5,'failed',$6,$7)`,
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
    res.status(400).json({ success: false, message });
  }
}

export async function listHistory(req: Request, res: Response) {
  const i = identity(req, res);
  if (!i) return;
  const result = await pool.query(
    `SELECT id, connection_id, sql_text, statement_type, status, row_count, duration_ms, error_message, created_at FROM public.sql_query_executions WHERE organization_id=$1 ORDER BY created_at DESC LIMIT 100`,
    [i.organizationId],
  );
  res.json({ success: true, data: result.rows });
}
