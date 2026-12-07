import type { Request, Response } from "express";
import { z } from "zod";
import { registerUser, loginUser } from "../services/auth.service.ts";
import {
  resendEmailVerification,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
} from "../services/emailAuth.service.ts";

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(72),
  organizationName: z.string().trim().min(2).max(150).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(72),
});

export async function register(req: Request, res: Response): Promise<void> {
  const parsed = registerSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid registration details",
      errors: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const user = await registerUser(
      parsed.data.name,
      parsed.data.email,
      parsed.data.password,
      parsed.data.organizationName,
    );

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: { user },
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "EMAIL_ALREADY_EXISTS") {
      res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
      return;
    }

    // PostgreSQL unique-constraint protection against concurrent requests.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
      return;
    }

    console.error("Registration error:", error);

    res.status(500).json({
      success: false,
      message: "Registration failed",
    });
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid login details",
      errors: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await loginUser(parsed.data.email, parsed.data.password);

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: result,
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "EMAIL_NOT_VERIFIED") {
      res.status(403).json({ success: false, message: "Please verify your email address before logging in.", code: "EMAIL_NOT_VERIFIED" });
      return;
    }

    if (error instanceof Error && error.message === "INVALID_CREDENTIALS") {
      res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
      return;
    }

    console.error("Login error:", error);

    res.status(500).json({
      success: false,
      message: "Login failed",
    });
  }
}


export async function verifyEmailHandler(req: Request, res: Response): Promise<void> {
  const parsed = z.object({ token: z.string().min(32).max(128) }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "Invalid verification token." }); return; }
  try {
    await verifyEmail(parsed.data.token);
    res.status(200).json({ success: true, message: "Email verified successfully." });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "VERIFICATION_INVALID_OR_EXPIRED") {
      res.status(400).json({ success: false, message: "Verification link is invalid or expired." });
      return;
    }
    console.error("Email verification error:", error);
    res.status(500).json({ success: false, message: "Unable to verify email." });
  }
}

export async function resendVerificationHandler(req: Request, res: Response): Promise<void> {
  const parsed = z.object({ email: z.string().trim().email().max(255) }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "Invalid email address." }); return; }
  try {
    await resendEmailVerification(parsed.data.email);
    res.status(200).json({ success: true, message: "If the account exists and is unverified, a verification email was sent." });
  } catch (error) {
    console.error("Resend verification error:", error);
    res.status(500).json({ success: false, message: "Unable to resend verification email." });
  }
}

export async function forgotPasswordHandler(req: Request, res: Response): Promise<void> {
  const parsed = z.object({ email: z.string().trim().email().max(255) }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "Invalid email address." }); return; }
  await requestPasswordReset(parsed.data.email);
  res.status(200).json({ success: true, message: "If the account exists, a password reset email was sent." });
}

export async function resetPasswordHandler(req: Request, res: Response): Promise<void> {
  const parsed = z.object({ token: z.string().min(32).max(128), password: z.string().min(8).max(72) }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "Invalid reset details." }); return; }
  try {
    await resetPassword(parsed.data.token, parsed.data.password);
    res.status(200).json({ success: true, message: "Password reset successfully." });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "RESET_INVALID_OR_EXPIRED") {
      res.status(400).json({ success: false, message: "Reset link is invalid or expired." });
      return;
    }
    console.error("Password reset error:", error);
    res.status(500).json({ success: false, message: "Unable to reset password." });
  }
}
