import { apiRequest } from "../lib/api";

interface SignupPayload {
  name: string;
  email: string;
  password: string;
  organizationName?: string;
}

interface LoginPayload {
  email: string;
  password: string;
  organizationName?: string;
}

interface OrganizationMembership {
  id: string;
  name: string;
  slug: string;
  role: "owner" | "admin" | "analyst" | "viewer";
}

interface AuthResponse {
  success?: boolean;
  message?: string;
  accessToken: string;
  tokenType?: string;
  expiresIn?: number;
  user: {
    id: string;
    name: string;
    email: string;
  };
  organizations?: OrganizationMembership[];
}

interface AuthApiResponse {
  success?: boolean;
  message?: string;
  data?: AuthResponse;
  accessToken?: string;
  user?: AuthResponse["user"];
}

function normalizeAuthResponse(response: AuthApiResponse): AuthResponse {
  const payload = response.data ?? response;

  if (!payload.accessToken) {
    throw new Error(response.message || "Authentication failed");
  }

  return payload as AuthResponse;
}

export function signupUser(data: SignupPayload) {
  return apiRequest<AuthApiResponse>("/auth/register", "", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function loginUser(data: LoginPayload) {
  return apiRequest<AuthApiResponse>("/auth/login", "", {
    method: "POST",
    body: JSON.stringify(data),
  }).then(normalizeAuthResponse);
}


export function verifyEmail(token: string) {
  return apiRequest<{ success: boolean; message: string }>("/auth/verify-email", "", {
    method: "POST", body: JSON.stringify({ token }),
  });
}

export function resendVerification(email: string) {
  return apiRequest<{ success: boolean; message: string }>("/auth/resend-verification", "", {
    method: "POST", body: JSON.stringify({ email }),
  });
}

export function forgotPassword(email: string) {
  return apiRequest<{ success: boolean; message: string }>("/auth/forgot-password", "", {
    method: "POST", body: JSON.stringify({ email }),
  });
}

export function resetPassword(token: string, password: string) {
  return apiRequest<{ success: boolean; message: string }>("/auth/reset-password", "", {
    method: "POST", body: JSON.stringify({ token, password }),
  });
}
