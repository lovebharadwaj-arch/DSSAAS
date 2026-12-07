import { createHash, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { pool } from "../config/postragesql.ts";

export type InvitationRole = "admin" | "analyst" | "viewer";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function getActorRole(organizationId: string, actorId: string) {
  const result = await pool.query<{ role: string }>(
    `SELECT role FROM public.memberships
     WHERE organization_id = $1 AND user_id = $2 LIMIT 1`,
    [organizationId, actorId],
  );
  return result.rows[0]?.role ?? null;
}

async function sendInvitationEmail(
  email: string,
  token: string,
  organizationName: string,
) {
  const host = process.env.SMTP_HOST;
  if (!host) return { delivered: false };

  const transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });

  const clientUrl = (process.env.CLIENT_URL ?? "http://localhost:5173").replace(
    /\/+$/,
    "",
  );
  const link = `${clientUrl}/accept-invitation?token=${encodeURIComponent(token)}`;

  await transporter.sendMail({
    from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
    to: email,
    subject: `Invitation to join ${organizationName}`,
    text: `You have been invited to join ${organizationName}. Accept: ${link}\nThis invitation expires in 7 days.`,
  });

  return { delivered: true };
}

export async function createInvitation(
  organizationId: string,
  actorId: string,
  emailInput: string,
  role: InvitationRole,
) {
  const email = emailInput.trim().toLowerCase();
  const actorRole = await getActorRole(organizationId, actorId);
  if (actorRole !== "owner" && actorRole !== "admin") {
    throw new Error("ORGANIZATION_PERMISSION_DENIED");
  }
  if (actorRole === "admin" && role === "admin") {
    throw new Error("INSUFFICIENT_ROLE_TO_ASSIGN");
  }

  const existingMember = await pool.query(
    `SELECT 1 FROM public.memberships m
     JOIN public.users u ON u.id = m.user_id
     WHERE m.organization_id = $1 AND u.email = $2 LIMIT 1`,
    [organizationId, email],
  );
  if ((existingMember.rowCount ?? 0) > 0)
    throw new Error("USER_ALREADY_MEMBER");

  await pool.query(
    `UPDATE public.organization_invitations
     SET revoked_at = NOW()
     WHERE organization_id = $1 AND lower(email) = $2
       AND accepted_at IS NULL AND revoked_at IS NULL`,
    [organizationId, email],
  );

  const organization = await pool.query<{ name: string }>(
    `SELECT name FROM public.organizations WHERE id = $1 LIMIT 1`,
    [organizationId],
  );

  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const result = await pool.query(
    `INSERT INTO public.organization_invitations
       (organization_id, email, role, invited_by, token_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '7 days')
     RETURNING id, organization_id, email, role, expires_at, created_at`,
    [organizationId, email, role, actorId, tokenHash],
  );

  const delivery = await sendInvitationEmail(
    email,
    token,
    organization.rows[0]?.name ?? "DSSAAS Workspace",
  );
  return {
    invitation: result.rows[0],
    ...delivery,
    token: delivery.delivered ? undefined : token,
  };
}

export async function listInvitations(organizationId: string, actorId: string) {
  const actorRole = await getActorRole(organizationId, actorId);
  if (actorRole !== "owner" && actorRole !== "admin") {
    throw new Error("ORGANIZATION_PERMISSION_DENIED");
  }
  const result = await pool.query(
    `SELECT i.id, i.organization_id, i.email, i.role, i.expires_at,
            i.accepted_at, i.revoked_at, i.created_at,
            u.name AS invited_by_name
     FROM public.organization_invitations i
     JOIN public.users u ON u.id = i.invited_by
     WHERE i.organization_id = $1
     ORDER BY i.created_at DESC`,
    [organizationId],
  );
  return result.rows;
}

export async function revokeInvitation(
  organizationId: string,
  actorId: string,
  invitationId: string,
) {
  const actorRole = await getActorRole(organizationId, actorId);
  if (actorRole !== "owner" && actorRole !== "admin")
    throw new Error("ORGANIZATION_PERMISSION_DENIED");
  const result = await pool.query(
    `UPDATE public.organization_invitations
     SET revoked_at = NOW()
     WHERE id = $1 AND organization_id = $2
       AND accepted_at IS NULL AND revoked_at IS NULL
     RETURNING id`,
    [invitationId, organizationId],
  );
  if ((result.rowCount ?? 0) === 0) throw new Error("INVITATION_NOT_FOUND");
}

export async function acceptInvitation(
  token: string,
  userId: string,
  userEmail: string,
) {
  const tokenHash = hashToken(token);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const invitationResult = await client.query<{
      id: string;
      organization_id: string;
      email: string;
      role: "admin" | "analyst" | "viewer";
    }>(
      `SELECT id, organization_id, email, role
       FROM public.organization_invitations
       WHERE token_hash = $1 AND accepted_at IS NULL AND revoked_at IS NULL
         AND expires_at > NOW()
       FOR UPDATE`,
      [tokenHash],
    );
    const invitation = invitationResult.rows[0];
    if (!invitation) throw new Error("INVITATION_INVALID_OR_EXPIRED");
    if (invitation.email !== userEmail.trim().toLowerCase())
      throw new Error("INVITATION_EMAIL_MISMATCH");

    await client.query(
      `INSERT INTO public.memberships (organization_id, user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (organization_id, user_id) DO NOTHING`,
      [invitation.organization_id, userId, invitation.role],
    );
    await client.query(
      `UPDATE public.organization_invitations SET accepted_at = NOW() WHERE id = $1`,
      [invitation.id],
    );
    await client.query("COMMIT");
    return {
      organizationId: invitation.organization_id,
      role: invitation.role,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
