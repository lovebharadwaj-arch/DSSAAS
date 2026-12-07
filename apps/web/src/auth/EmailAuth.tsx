import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { resetPassword, verifyEmail } from "../service/authService";

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [status, setStatus] = useState("Verifying your email…");
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (!token) { setStatus("This verification link is missing a token."); return; }
    verifyEmail(token).then(() => { setOk(true); setStatus("Email verified successfully. You can now sign in."); }).catch((error) => setStatus(error instanceof Error ? error.message : "Unable to verify email."));
  }, [token]);

  return <main className="mx-auto my-20 max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center">
    <h1 className="text-2xl font-bold text-slate-900">Email verification</h1>
    <p className={`mt-4 text-sm ${ok ? "text-emerald-700" : "text-slate-600"}`}>{status}</p>
    <Link to="/login" className="mt-6 inline-block rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white">Continue to login</Link>
  </main>;
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setLoading(true); setMessage("");
    try {
      const { forgotPassword } = await import("../service/authService");
      const result = await forgotPassword(email);
      setMessage(result.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to request password reset.");
    } finally { setLoading(false); }
  }

  return <main className="mx-auto my-20 max-w-md rounded-3xl border border-slate-200 bg-white p-8">
    <h1 className="text-2xl font-bold text-slate-900">Forgot password</h1>
    <form onSubmit={submit} className="mt-6">
      <label className="mb-2 block text-sm font-medium text-slate-700">Email address</label>
      <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900" />
      {message && <p className="mt-4 text-sm text-slate-600">{message}</p>}
      <button disabled={loading} className="mt-5 w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white">{loading ? "Sending…" : "Send reset link"}</button>
    </form>
  </main>;
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirm) { setMessage("Passwords do not match."); return; }
    try { const result = await resetPassword(token, password); setMessage(result.message); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Unable to reset password."); }
  }

  return <main className="mx-auto my-20 max-w-md rounded-3xl border border-slate-200 bg-white p-8">
    <h1 className="text-2xl font-bold text-slate-900">Reset password</h1>
    <form onSubmit={submit} className="mt-6 space-y-4">
      <input required minLength={8} type="password" placeholder="New password" value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900" />
      <input required minLength={8} type="password" placeholder="Confirm password" value={confirm} onChange={(event) => setConfirm(event.target.value)} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900" />
      {message && <p className="text-sm text-slate-600">{message}</p>}
      <button className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white">Reset password</button>
    </form>
  </main>;
}
