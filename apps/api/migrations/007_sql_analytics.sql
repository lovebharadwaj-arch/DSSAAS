BEGIN;

CREATE TABLE IF NOT EXISTS public.sql_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    name VARCHAR(150) NOT NULL,
    db_type VARCHAR(20) NOT NULL CHECK (db_type IN ('postgresql', 'mysql', 'sqlite', 'sqlserver')),
    host TEXT,
    port INTEGER CHECK (port IS NULL OR (port > 0 AND port <= 65535)),
    database_name TEXT,
    username TEXT,
    encrypted_credentials TEXT,
    ssl_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    read_only BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(20) NOT NULL DEFAULT 'untested' CHECK (status IN ('untested', 'connected', 'failed')),
    last_connected_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS idx_sql_connections_org
    ON public.sql_connections(organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.saved_sql_queries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES public.sql_connections(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    sql_text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_sql_queries_org
    ON public.saved_sql_queries(organization_id, connection_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.sql_query_executions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES public.sql_connections(id) ON DELETE CASCADE,
    executed_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    sql_text TEXT NOT NULL,
    statement_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('success', 'blocked', 'failed')),
    row_count INTEGER,
    duration_ms INTEGER CHECK (duration_ms IS NULL OR duration_ms >= 0),
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sql_executions_org_history
    ON public.sql_query_executions(organization_id, created_at DESC);

COMMIT;
