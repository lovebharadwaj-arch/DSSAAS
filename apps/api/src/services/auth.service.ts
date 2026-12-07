import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { pool } from "../config/postragesql.ts";
import { sendSignupVerificationEmail, sendLoginNotification } from "./emailAuth.service.ts";

interface UserRecord {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  email_verified_at: Date | null;
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters");
  }

  return secret;
}

export async function registerUser(
  name: string,
  email: string,
  password: string,
  organizationName?: string,
) {
  const normalizedEmail = email.trim().toLowerCase();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existingUser = await client.query(
      "SELECT id FROM public.users WHERE email = $1",
      [normalizedEmail],
    );

    if ((existingUser.rowCount ?? 0) > 0) {
      throw new Error("EMAIL_ALREADY_EXISTS");
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await client.query(
      `INSERT INTO public.users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, created_at`,
      [name.trim(), normalizedEmail, passwordHash],
    );

    const user = result.rows[0];
    let organization = null;

    const shouldCreateOrganization = organizationName !== undefined || true;
    if (shouldCreateOrganization) {
      const safeName = organizationName?.trim() || `${name.trim()} Workspace`;
      const baseSlug = safeName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 80) || "organization";
      const slug = `${baseSlug}-${randomBytes(3).toString("hex")}`;

      const organizationResult = await client.query(
        `INSERT INTO public.organizations (name, slug, created_by)
         VALUES ($1, $2, $3)
         RETURNING id, name, slug, created_by, created_at, updated_at`,
        [safeName, slug, user.id],
      );
      organization = organizationResult.rows[0];

      await client.query(
        `INSERT INTO public.memberships (organization_id, user_id, role)
         VALUES ($1, $2, 'owner')`,
        [organization.id, user.id],
      );
    }

    await client.query("COMMIT");
    const verification = await sendSignupVerificationEmail(user.id, normalizedEmail, user.name);
    return { ...user, organization, role: organization ? "owner" : undefined, verification };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function loginUser(email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase();

  const result = await pool.query<UserRecord>(
    `SELECT id, name, email, password_hash, email_verified_at
     FROM public.users
     WHERE email = $1`,
    [normalizedEmail],
  );

  const user = result.rows[0];

  if (!user) {
    throw new Error("INVALID_CREDENTIALS");
  }

  const passwordMatches = await bcrypt.compare(password, user.password_hash);

  if (!passwordMatches) {
    throw new Error("INVALID_CREDENTIALS");
  }

  if (!user.email_verified_at) {
    throw new Error("EMAIL_NOT_VERIFIED");
  }

  const accessToken = jwt.sign({ email: user.email }, getJwtSecret(), {
    subject: user.id,
    expiresIn: "600m",
    issuer: "data-analytics-saas",
    audience: "data-analytics-saas-api",
  });

  void sendLoginNotification(user.email, user.name);

  const membershipsResult = await pool.query(
    `SELECT o.id, o.name, o.slug, m.role
     FROM public.memberships m
     INNER JOIN public.organizations o ON o.id = m.organization_id
     WHERE m.user_id = $1
     ORDER BY o.created_at DESC`,
    [user.id],
  );

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
    },
    organizations: membershipsResult.rows,
    accessToken,
    tokenType: "Bearer",
    expiresIn: 3600000,
  };
}
