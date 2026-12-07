import type { NextFunction, Request, Response } from "express";
import { pool } from "../config/postragesql.ts";
import type { AuthenticatedRequest } from "./auth.middleware.ts";

export type OrganizationRole = "owner" | "admin" | "analyst" | "viewer";

export function requireOrganizationRole(...allowedRoles: OrganizationRole[]) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const auth = req as AuthenticatedRequest;
    const organizationId = req.params.organizationId;
    if (!auth.user?.id || typeof organizationId !== "string") {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    try {
      const result = await pool.query<{ role: OrganizationRole }>(
        `SELECT role FROM public.memberships
         WHERE organization_id = $1 AND user_id = $2 LIMIT 1`,
        [organizationId, auth.user.id],
      );
      const role = result.rows[0]?.role;
      if (!role || !allowedRoles.includes(role)) {
        res
          .status(403)
          .json({
            success: false,
            message: "Insufficient organization permissions.",
          });
        return;
      }
      next();
    } catch (error) {
      console.error("RBAC verification error:", error);
      res
        .status(500)
        .json({ success: false, message: "Failed to verify permissions." });
    }
  };
}
