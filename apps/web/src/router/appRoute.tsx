import { lazy, Suspense, type ReactNode } from "react";
import { Route, Routes } from "react-router-dom";

import ProtectedRoute from "./protectedRoute";

const Login = lazy(() => import("../auth/Login"));
const Signup = lazy(() => import("../auth/Signup"));
const VerifyEmail = lazy(() => import("../auth/EmailAuth").then((m) => ({ default: m.VerifyEmailPage })));
const ForgotPassword = lazy(() => import("../auth/EmailAuth").then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPassword = lazy(() => import("../auth/EmailAuth").then((m) => ({ default: m.ResetPasswordPage })));
const AcceptInvitation = lazy(() => import("../auth/AcceptInvitation"));
const DataPages = lazy(() => import("../Pages/datasets/DataPages"));
const Home = lazy(() => import("../Pages/Home"));
const DSSAASLayout = lazy(() => import("./DSAASLayout"));

function RouteFallback({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[180px] items-center justify-center text-sm text-slate-400">
          Loading…
        </div>
      }>
      {children}
    </Suspense>
  );
}

export default function AppRoute() {
  return (
    <Routes>
      {/* Public pages: no dashboard sidebar */}
      <Route
        path="/"
        element={
          <RouteFallback>
            <Login />
          </RouteFallback>
        }
      />
      <Route
        path="/login"
        element={
          <RouteFallback>
            <Login />
          </RouteFallback>
        }
      />
      <Route
        path="/signup"
        element={
          <RouteFallback>
            <Signup />
          </RouteFallback>
        }
      />
      <Route path="/verify-email" element={<RouteFallback><VerifyEmail /></RouteFallback>} />
      <Route path="/forgot-password" element={<RouteFallback><ForgotPassword /></RouteFallback>} />
      <Route path="/reset-password" element={<RouteFallback><ResetPassword /></RouteFallback>} />
      <Route path="/accept-invitation" element={<RouteFallback><AcceptInvitation /></RouteFallback>} />

      {/* Authentication check */}
      <Route element={<ProtectedRoute />}>
        {/* Shared dashboard layout */}
        <Route
          element={
            <RouteFallback>
              <DSSAASLayout />
            </RouteFallback>
          }>
          <Route
            path="/home"
            element={
              <RouteFallback>
                <Home />
              </RouteFallback>
            }
          />
          <Route
            path="/dataPages"
            element={
              <RouteFallback>
                <DataPages />
              </RouteFallback>
            }
          />
        </Route>
      </Route>
    </Routes>
  );
}
