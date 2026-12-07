import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { acceptOrganizationInvitation } from "../lib/organizationApi";

export default function AcceptInvitationPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [status, setStatus] = useState("Accepting invitation…");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const authToken = sessionStorage.getItem("accessToken") ?? localStorage.getItem("auth_token") ?? "";
    if (!token) { setStatus("This invitation link is missing a token."); return; }
    if (!authToken) { setStatus("Please sign in with the invited email address, then open this link again."); return; }

    acceptOrganizationInvitation(authToken, token)
      .then((result) => {
        const membership = result.data as { organizationId?: string } | undefined;
        if (membership?.organizationId) sessionStorage.setItem("organizationId", membership.organizationId);
        setSuccess(true);
        setStatus("Invitation accepted. The organization is now available in your workspace.");
      })
      .catch((error) => setStatus(error instanceof Error ? error.message : "Unable to accept invitation."));
  }, [token]);

  return <main className="mx-auto my-20 max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center">
    <h1 className="text-2xl font-bold text-slate-900">Organization invitation</h1>
    <p className={`mt-4 text-sm ${success ? "text-emerald-700" : "text-slate-600"}`}>{status}</p>
    {!sessionStorage.getItem("accessToken") && !localStorage.getItem("auth_token") ? (
      <Link to={`/login?next=${encodeURIComponent(`/accept-invitation?token=${token}`)}`} className="mt-6 inline-block rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white">Sign in</Link>
    ) : (
      <Link to="/home" className="mt-6 inline-block rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white">Open workspace</Link>
    )}
  </main>;
}
