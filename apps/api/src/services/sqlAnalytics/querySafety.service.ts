export type SqlStatementType =
  | "SELECT"
  | "INSERT"
  | "UPDATE"
  | "DELETE"
  | "WITH"
  | "OTHER";

const forbidden =
  /\b(DROP|TRUNCATE|ALTER|CREATE|GRANT|REVOKE|EXEC(?:UTE)?|CALL|COPY|ATTACH|DETACH|VACUUM|PRAGMA)\b/i;

export function analyzeSql(sql: string): {
  safe: boolean;
  type: SqlStatementType;
  reason?: string;
} {
  const normalized = sql.trim().replace(/\s+/g, " ");
  if (!normalized)
    return { safe: false, type: "OTHER", reason: "SQL text is required." };
  if (normalized.length > 100_000)
    return {
      safe: false,
      type: "OTHER",
      reason: "Query exceeds the maximum size.",
    };
  if (forbidden.test(normalized))
    return {
      safe: false,
      type: "OTHER",
      reason: "This operation is not allowed by the SQL analytics service.",
    };

  const typeMatch = normalized.match(
    /^((?:WITH\b)|SELECT\b|INSERT\b|UPDATE\b|DELETE\b)/i,
  );
  const keyword = typeMatch?.[1]?.toUpperCase();
  if (keyword === "WITH") return { safe: true, type: "WITH" };
  if (keyword === "SELECT") return { safe: true, type: "SELECT" };
  if (keyword === "INSERT") return { safe: true, type: "INSERT" };
  if (keyword === "UPDATE") return { safe: true, type: "UPDATE" };
  if (keyword === "DELETE") return { safe: true, type: "DELETE" };
  return {
    safe: false,
    type: "OTHER",
    reason: "Only data queries and CTEs are supported.",
  };
}

export function ensureReadOnlyExecution(
  sql: string,
  readOnly: boolean,
): { allowed: boolean; reason?: string } {
  const result = analyzeSql(sql);
  if (!result.safe) return { allowed: false, reason: result.reason };
  if (readOnly && result.type !== "SELECT" && result.type !== "WITH") {
    return {
      allowed: false,
      reason:
        "Write operations require an Admin/Analyst connection that is not read-only.",
    };
  }
  return { allowed: true };
}
