-- Power BI-style BI reports and dashboards

CREATE TABLE IF NOT EXISTS public.bi_dashboards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  dataset_id UUID,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  is_shared BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (dataset_id, organization_id)
    REFERENCES public.datasets(id, organization_id) ON DELETE SET NULL,
  UNIQUE (id, organization_id)
);

CREATE INDEX IF NOT EXISTS idx_bi_dashboards_org_updated
  ON public.bi_dashboards(organization_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.bi_dashboard_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  dashboard_id UUID NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (dashboard_id, organization_id)
    REFERENCES public.bi_dashboards(id, organization_id) ON DELETE CASCADE,
  UNIQUE (dashboard_id, version)
);

CREATE TABLE IF NOT EXISTS public.bi_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  dashboard_id UUID,
  action VARCHAR(50) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (dashboard_id, organization_id)
    REFERENCES public.bi_dashboards(id, organization_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_bi_audit_org_created
  ON public.bi_audit_logs(organization_id, created_at DESC);
