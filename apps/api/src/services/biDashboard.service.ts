import { pool } from "../config/postragesql.ts";

export async function listBiDashboards(
  organizationId: string,
  limit: number,
  offset: number,
) {
  const result = await pool.query(
    `SELECT id, organization_id, name, description, dataset_id, config, status,
            version, is_shared, created_at, updated_at
       FROM public.bi_dashboards
      WHERE organization_id = $1 AND status <> 'archived'
      ORDER BY updated_at DESC LIMIT $2 OFFSET $3`,
    [organizationId, limit, offset],
  );
  return result.rows;
}

export async function getBiDashboard(
  organizationId: string,
  dashboardId: string,
) {
  const result = await pool.query(
    `SELECT id, organization_id, name, description, dataset_id, config, status,
            version, is_shared, created_at, updated_at
       FROM public.bi_dashboards
      WHERE organization_id = $1 AND id = $2 AND status <> 'archived' LIMIT 1`,
    [organizationId, dashboardId],
  );
  return result.rows[0] ?? null;
}

export async function createBiDashboard(input: {
  organizationId: string;
  userId: string;
  name: string;
  description?: string;
  datasetId?: string | null;
  config: Record<string, unknown>;
  status?: string;
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO public.bi_dashboards
       (organization_id, created_by, name, description, dataset_id, config, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING *`,
      [
        input.organizationId,
        input.userId,
        input.name,
        input.description ?? null,
        input.datasetId ?? null,
        JSON.stringify(input.config),
        input.status ?? "draft",
      ],
    );
    const dashboard = result.rows[0];
    await client.query(
      `INSERT INTO public.bi_dashboard_versions
       (organization_id, dashboard_id, version, config, created_by)
       VALUES ($1,$2,1,$3,$4)`,
      [
        input.organizationId,
        dashboard.id,
        JSON.stringify(input.config),
        input.userId,
      ],
    );
    await client.query(
      `INSERT INTO public.bi_audit_logs (organization_id, actor_id, dashboard_id, action, details)
       VALUES ($1,$2,$3,'create',$4)`,
      [
        input.organizationId,
        input.userId,
        dashboard.id,
        JSON.stringify({ name: input.name }),
      ],
    );
    await client.query("COMMIT");
    return dashboard;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateBiDashboard(input: {
  organizationId: string;
  dashboardId: string;
  userId: string;
  name?: string;
  description?: string | null;
  datasetId?: string | null;
  config?: Record<string, unknown>;
  status?: string;
  isShared?: boolean;
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(
      `SELECT * FROM public.bi_dashboards WHERE organization_id=$1 AND id=$2 LIMIT 1`,
      [input.organizationId, input.dashboardId],
    );
    if (!current.rows[0]) throw new Error("DASHBOARD_NOT_FOUND");
    const dashboard = current.rows[0];
    const name = input.name ?? dashboard.name;
    const description =
      input.description !== undefined
        ? input.description
        : dashboard.description;
    const datasetId =
      input.datasetId !== undefined ? input.datasetId : dashboard.dataset_id;
    const config = input.config ?? dashboard.config;
    const status = input.status ?? dashboard.status;
    const isShared = input.isShared ?? dashboard.is_shared;
    const version = Number(dashboard.version) + 1;
    const result = await client.query(
      `UPDATE public.bi_dashboards
          SET name=$3, description=$4, dataset_id=$5, config=$6, status=$7,
              is_shared=$8, version=$9, updated_at=NOW()
        WHERE organization_id=$1 AND id=$2
        RETURNING *`,
      [
        input.organizationId,
        input.dashboardId,
        name,
        description,
        datasetId,
        JSON.stringify(config),
        status,
        isShared,
        version,
      ],
    );
    await client.query(
      `INSERT INTO public.bi_dashboard_versions
       (organization_id,dashboard_id,version,config,created_by)
       VALUES ($1,$2,$3,$4,$5)`,
      [
        input.organizationId,
        input.dashboardId,
        version,
        JSON.stringify(config),
        input.userId,
      ],
    );
    await client.query(
      `INSERT INTO public.bi_audit_logs (organization_id,actor_id,dashboard_id,action,details)
       VALUES ($1,$2,$3,'update',$4)`,
      [
        input.organizationId,
        input.userId,
        input.dashboardId,
        JSON.stringify({ version }),
      ],
    );
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function duplicateBiDashboard(
  organizationId: string,
  dashboardId: string,
  userId: string,
) {
  const original = await getBiDashboard(organizationId, dashboardId);
  if (!original) throw new Error("DASHBOARD_NOT_FOUND");
  return createBiDashboard({
    organizationId,
    userId,
    name: `${original.name} Copy`,
    description: original.description,
    datasetId: original.dataset_id,
    config: original.config,
    status: "draft",
  });
}

export async function deleteBiDashboard(
  organizationId: string,
  dashboardId: string,
  userId: string,
) {
  const result = await pool.query(
    `UPDATE public.bi_dashboards SET status='archived', updated_at=NOW()
      WHERE organization_id=$1 AND id=$2 AND status <> 'archived' RETURNING id`,
    [organizationId, dashboardId],
  );
  if (!result.rows[0]) throw new Error("DASHBOARD_NOT_FOUND");
  await pool.query(
    `INSERT INTO public.bi_audit_logs (organization_id,actor_id,dashboard_id,action,details)
     VALUES ($1,$2,$3,'delete',$4)`,
    [organizationId, userId, dashboardId, JSON.stringify({})],
  );
}

export async function listBiDashboardVersions(
  organizationId: string,
  dashboardId: string,
) {
  const result = await pool.query(
    `SELECT id,organization_id,dashboard_id,version,config,created_by,created_at
       FROM public.bi_dashboard_versions
      WHERE organization_id=$1 AND dashboard_id=$2
      ORDER BY version DESC`,
    [organizationId, dashboardId],
  );
  return result.rows;
}
