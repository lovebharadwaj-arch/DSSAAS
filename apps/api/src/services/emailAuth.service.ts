import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { pool } from "../config/postragesql.ts";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function sendEmail(
  to: string,
  subject: string,
  text: string,
): Promise<boolean> {
  const host = process.env.SMTP_HOST;
  if (!host) return false;

  const transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
    to,
    subject,
    text,
  });
  return true;
}

export async function sendLoginNotification(email: string, name: string) {
  try {
    return await sendEmail(
      email,
      "New DSSAAS login",
      `Hi ${name},\n\nA new login to your DSSAAS account was completed. If this was not you, reset your password immediately.`,
    );
  } catch (error) {
    console.error("Login notification email failed:", error);
    return false;
  }
}

async function createAuthToken(
  userId: string,
  purpose: "email_verification" | "password_reset",
  lifetimeMinutes: number,
) {
  const token = randomBytes(32).toString("base64url");
  await pool.query(
    `UPDATE public.email_auth_tokens
     SET used_at = NOW()
     WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL`,
    [userId, purpose],
  );
  await pool.query(
    `INSERT INTO public.email_auth_tokens (user_id, token_hash, purpose, expires_at)
     VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 minute'))`,
    [userId, hashToken(token), purpose, lifetimeMinutes],
  );
  return token;
}

export async function sendSignupVerificationEmail(
  userId: string,
  email: string,
  name: string,
) {
  const token = await createAuthToken(userId, "email_verification", 24 * 60);
  const clientUrl = (process.env.CLIENT_URL ?? "http://localhost:5173").replace(
    /\/+$/,
    "",
  );
  const link = `${clientUrl}/verify-email?token=${encodeURIComponent(token)}`;
  let delivered = false;
  try {
    delivered = await sendEmail(
      email,
      "Verify your DSSAAS email address",
      `Hi ${name},\n\nVerify your DSSAAS account: ${link}\n\nThis link expires in 24 hours.`,
    );
  } catch (error) {
    console.error("Signup verification email failed:", error);
  }
  return delivered ? { delivered: true } : { delivered: false, token };
}

export async function verifyEmail(token: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{ user_id: string }>(
      `SELECT user_id FROM public.email_auth_tokens
       WHERE token_hash = $1 AND purpose = 'email_verification'
         AND used_at IS NULL AND expires_at > NOW()
       FOR UPDATE`,
      [hashToken(token)],
    );
    const record = result.rows[0];
    if (!record) throw new Error("VERIFICATION_INVALID_OR_EXPIRED");

    await client.query(
      `UPDATE public.users SET email_verified_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [record.user_id],
    );
    await client.query(
      `UPDATE public.email_auth_tokens SET used_at = NOW() WHERE token_hash = $1`,
      [hashToken(token)],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function resendEmailVerification(emailInput: string) {
  const email = emailInput.trim().toLowerCase();
  const user = await pool.query<{
    id: string;
    name: string;
    email_verified_at: Date | null;
  }>(
    `SELECT id, name, email_verified_at FROM public.users WHERE email = $1 LIMIT 1`,
    [email],
  );
  if (!user.rows[0] || user.rows[0].email_verified_at)
    return { delivered: false, alreadyVerified: true };
  const result = await sendSignupVerificationEmail(
    user.rows[0].id,
    email,
    user.rows[0].name,
  );
  return { ...result, alreadyVerified: false };
}

export async function requestPasswordReset(emailInput: string) {
  const email = emailInput.trim().toLowerCase();
  const user = await pool.query<{ id: string; name: string }>(
    `SELECT id, name FROM public.users WHERE email = $1 LIMIT 1`,
    [email],
  );

  if (!user.rows[0]) return { delivered: false };

  const token = await createAuthToken(user.rows[0].id, "password_reset", 60);
  const clientUrl = (process.env.CLIENT_URL ?? "http://localhost:5173").replace(
    /\/+$/,
    "",
  );
  const link = `${clientUrl}/reset-password?token=${encodeURIComponent(token)}`;
  let delivered = false;
  try {
    delivered = await sendEmail(
      email,
      "Reset your DSSAAS password",
      `Hi ${user.rows[0].name},\n\nReset your password: ${link}\n\nThis link expires in 60 minutes. If you did not request this, ignore this email.`,
    );
  } catch (error) {
    console.error("Password reset email failed:", error);
  }
  return delivered ? { delivered: true } : { delivered: false, token };
}

export async function resetPassword(token: string, password: string) {
  const tokenHash = hashToken(token);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{ user_id: string }>(
      `SELECT user_id FROM public.email_auth_tokens
       WHERE token_hash = $1 AND purpose = 'password_reset'
         AND used_at IS NULL AND expires_at > NOW()
       FOR UPDATE`,
      [tokenHash],
    );
    const record = result.rows[0];
    if (!record) throw new Error("RESET_INVALID_OR_EXPIRED");

    const passwordHash = await bcrypt.hash(password, 12);
    await client.query(
      `UPDATE public.users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
      [passwordHash, record.user_id],
    );
    await client.query(
      `UPDATE public.email_auth_tokens SET used_at = NOW() WHERE token_hash = $1`,
      [tokenHash],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
