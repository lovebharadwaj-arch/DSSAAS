import type { Request, Response } from "express";
import { z } from "zod";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.ts";
import {
  acceptInvitation,
  createInvitation,
  listInvitations,
  revokeInvitation,
} from "../services/invitation.service.ts";

const uuidSchema = z.string().uuid();
const inviteSchema = z.object({
  email: z.string().trim().email().max(255),
  role: z.enum(["admin", "analyst", "viewer"]),
});

function sendError(res: Response, error: unknown): void {
  const code = error instanceof Error ? error.message : "";
  const known: Record<string, [number, string]> = {
    ORGANIZATION_PERMISSION_DENIED: [
      403,
      "You cannot manage invitations for this organization.",
    ],
    INSUFFICIENT_ROLE_TO_ASSIGN: [403, "Admins cannot invite another admin."],
    USER_ALREADY_MEMBER: [409, "This user is already a member."],
    INVITATION_NOT_FOUND: [404, "Invitation not found."],
    INVITATION_INVALID_OR_EXPIRED: [
      400,
      "Invitation is invalid or has expired.",
    ],
    INVITATION_EMAIL_MISMATCH: [403, "Sign in with the invited email address."],
  };
  if (known[code]) {
    const [status, message] = known[code];
    res.status(status).json({ success: false, message });
    return;
  }
  console.error("Invitation error:", error);
  res
    .status(500)
    .json({ success: false, message: "Unable to process invitation." });
}

export async function createInvitationHandler(req: Request, res: Response) {
  const auth = req as AuthenticatedRequest;
  const organizationId = req.params.organizationId;
  if (
    !auth.user?.id ||
    typeof organizationId !== "string" ||
    !uuidSchema.safeParse(organizationId).success
  ) {
    res
      .status(400)
      .json({
        success: false,
        message: "Invalid organization or authentication.",
      });
    return;
  }
  const parsed = inviteSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({
        success: false,
        message: "Invalid invitation details.",
        errors: parsed.error.issues,
      });
    return;
  }
  try {
    const result = await createInvitation(
      organizationId,
      auth.user.id,
      parsed.data.email,
      parsed.data.role,
    );
    res
      .status(201)
      .json({
        success: true,
        message: "Invitation created successfully.",
        data: result,
      });
  } catch (error) {
    sendError(res, error);
  }
}

export async function listInvitationsHandler(req: Request, res: Response) {
  const auth = req as AuthenticatedRequest;
  const organizationId = req.params.organizationId;
  if (!auth.user?.id || typeof organizationId !== "string") {
    res
      .status(401)
      .json({ success: false, message: "Authentication required." });
    return;
  }
  try {
    const invitations = await listInvitations(organizationId, auth.user.id);
    res.status(200).json({ success: true, data: invitations });
  } catch (error) {
    sendError(res, error);
  }
}

export async function revokeInvitationHandler(req: Request, res: Response) {
  const auth = req as AuthenticatedRequest;
  const organizationId = req.params.organizationId;
  const invitationId = req.params.invitationId;
  if (
    !auth.user?.id ||
    typeof organizationId !== "string" ||
    typeof invitationId !== "string"
  ) {
    res.status(400).json({ success: false, message: "Invalid request." });
    return;
  }
  try {
    await revokeInvitation(organizationId, auth.user.id, invitationId);
    res.status(200).json({ success: true, message: "Invitation revoked." });
  } catch (error) {
    sendError(res, error);
  }
}

export async function acceptInvitationHandler(req: Request, res: Response) {
  const auth = req as AuthenticatedRequest;
  const parsed = z
    .object({ token: z.string().min(32).max(128) })
    .safeParse(req.body);
  if (!auth.user?.id) {
    res
      .status(401)
      .json({ success: false, message: "Authentication required." });
    return;
  }
  if (!parsed.success) {
    res
      .status(400)
      .json({ success: false, message: "Invalid invitation token." });
    return;
  }
  try {
    const membership = await acceptInvitation(
      parsed.data.token,
      auth.user.id,
      auth.user.email ?? "",
    );
    res
      .status(200)
      .json({
        success: true,
        message: "Invitation accepted.",
        data: membership,
      });
  } catch (error) {
    sendError(res, error);
  }
}
