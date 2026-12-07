import { sendMail } from "./smtp.ts";

function clientUrl(path: string): string {
  const base = (process.env.CLIENT_URL ?? "http://localhost:5173").replace(
    /\/+$/,
    "",
  );
  return `${base}${path}`;
}

export async function sendSignupVerificationEmail(
  to: string,
  name: string,
  token: string,
) {
  const link = clientUrl(`/verify-email?token=${encodeURIComponent(token)}`);
  return sendMail({
    to,
    subject: "Verify your DSSAAS email address",
    text: `Hi ${name},\n\nVerify your DSSAAS account: ${link}\n\nThis link expires in 24 hours.`,
    html: `<p>Hi ${name},</p><p>Verify your DSSAAS account.</p><p><a href="${link}">Verify email address</a></p><p>This link expires in 24 hours.</p>`,
  });
}

export async function sendLoginNotificationEmail(to: string, name: string) {
  return sendMail({
    to,
    subject: "New DSSAAS login",
    text: `Hi ${name},\n\nA new login to your DSSAAS account was completed. If this was not you, reset your password immediately.`,
    html: `<p>Hi ${name},</p><p>A new login to your DSSAAS account was completed.</p><p>If this was not you, reset your password immediately.</p>`,
  });
}

export async function sendPasswordResetEmail(
  to: string,
  name: string,
  token: string,
) {
  const link = clientUrl(`/reset-password?token=${encodeURIComponent(token)}`);
  return sendMail({
    to,
    subject: "Reset your DSSAAS password",
    text: `Hi ${name},\n\nReset your password: ${link}\n\nThis link expires in 60 minutes. If you did not request this, ignore this email.`,
    html: `<p>Hi ${name},</p><p><a href="${link}">Reset your password</a></p><p>This link expires in 60 minutes. If you did not request this, ignore this email.</p>`,
  });
}

export async function sendEmailVerifiedEmail(to: string, name: string) {
  return sendMail({
    to,
    subject: "Your DSSAAS email is verified",
    text: `Hi ${name},\n\nYour email address has been verified. You can now sign in to DSSAAS.`,
  });
}

export async function sendPasswordChangedEmail(to: string, name: string) {
  return sendMail({
    to,
    subject: "Your DSSAAS password was changed",
    text: `Hi ${name},\n\nYour DSSAAS password was changed. If you did not make this change, reset your password immediately.`,
  });
}
