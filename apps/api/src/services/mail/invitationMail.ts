import { sendMail } from "./smtp.ts";

export function sendOrganizationInvitationEmail(
  to: string,
  token: string,
  organizationName: string,
) {
  const base = (process.env.CLIENT_URL ?? "http://localhost:5173").replace(
    /\/+$/,
    "",
  );
  const link = `${base}/accept-invitation?token=${encodeURIComponent(token)}`;
  return sendMail({
    to,
    subject: `Invitation to join ${organizationName}`,
    text: `You have been invited to join ${organizationName}. Accept: ${link}\nThis invitation expires in 7 days.`,
    html: `<p>You have been invited to join <strong>${organizationName}</strong>.</p><p><a href="${link}">Accept invitation</a></p><p>This invitation expires in 7 days.</p>`,
  });
}
