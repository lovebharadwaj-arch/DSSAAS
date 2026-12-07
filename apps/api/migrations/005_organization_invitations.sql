BEGIN;

CREATE TABLE IF NOT EXISTS public.organization_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL
        REFERENCES public.organizations(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL
        CHECK (role IN ('admin', 'analyst', 'viewer')),
    invited_by UUID NOT NULL
        REFERENCES public.users(id) ON DELETE RESTRICT,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (accepted_at IS NULL OR revoked_at IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_org_invitations_org_created
    ON public.organization_invitations(organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_org_invitations_email
    ON public.organization_invitations(email);

CREATE INDEX IF NOT EXISTS idx_org_invitations_pending
    ON public.organization_invitations(organization_id, email, expires_at)
    WHERE accepted_at IS NULL AND revoked_at IS NULL;

COMMIT;
