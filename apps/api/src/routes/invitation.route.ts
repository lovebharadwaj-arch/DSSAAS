import { Router } from "express";
import {
  acceptInvitationHandler,
  createInvitationHandler,
  listInvitationsHandler,
  revokeInvitationHandler,
} from "../controllers/invitation.controller.ts";
import { authenticateToken } from "../middleware/auth.middleware.ts";

const router = Router({ mergeParams: true });

router.use(authenticateToken);
router.post("/invitations", createInvitationHandler);
router.get("/invitations", listInvitationsHandler);
router.delete("/invitations/:invitationId", revokeInvitationHandler);
router.post("/accept", acceptInvitationHandler);

export default router;
