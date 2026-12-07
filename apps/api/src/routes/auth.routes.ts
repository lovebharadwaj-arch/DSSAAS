import { Router } from "express";
import { register, login, verifyEmailHandler, resendVerificationHandler, forgotPasswordHandler, resetPasswordHandler } from "../controllers/auth.controller.ts";

const router = Router();

router.post("/register", register);
router.post("/login", login);


router.post("/verify-email", verifyEmailHandler);
router.post("/resend-verification", resendVerificationHandler);
router.post("/forgot-password", forgotPasswordHandler);
router.post("/reset-password", resetPasswordHandler);

export default router;
