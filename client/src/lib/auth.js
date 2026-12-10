"use client";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
const AUTH_URL = `${new URL(API_URL).origin}/api/auth`;

async function authRequest(endpoint, payload) {
  let response;
  try {
    response = await fetch(`${AUTH_URL}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new Error("Cannot connect to GlassChat server. Check that the backend is running.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.error) {
    throw new Error(result.message || result.error?.message || result.error || "Authentication failed. Please try again.");
  }
  return result;
}

export async function getSession() {
  try {
    const response = await fetch(`${AUTH_URL}/get-session`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      // A stalled auth endpoint must not leave the app in an infinite loading state.
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Could not check your session.");
    return response.json();
  } catch (error) {
    throw new Error(error.message || "Cannot connect to GlassChat server.");
  }
}

export async function signOut() {
  await authRequest("/sign-out", {});
  window.location.assign("/login");
}

export async function signInWithGoogle(callbackURL = "/") {
  const result = await authRequest("/sign-in/social", {
    provider: "google",
    callbackURL: new URL(callbackURL, window.location.origin).toString(),
  });
  if (!result.url) throw new Error("Google sign-in could not be started. Please try again.");
  window.location.assign(result.url);
}

export async function signInWithEmail({ email, password, rememberMe = true, callbackURL = "/" }) {
  const result = await authRequest("/sign-in/email", {
    email: email.trim(), password, rememberMe,
    callbackURL: new URL(callbackURL, window.location.origin).toString(),
  });
  if (!result.token && !result.session) {
    throw new Error("Login could not be completed. Please verify your email address.");
  }
  window.location.assign(new URL(callbackURL, window.location.origin).toString());
  return result;
}

export async function signUpWithEmail({ name, email, password, callbackURL = "/login" }) {
  return authRequest("/sign-up/email", {
    name: name.trim(), email: email.trim(), password,
    callbackURL: new URL(callbackURL, window.location.origin).toString(),
  });
}

export async function requestPasswordReset(email, redirectTo = "/reset-password") {
  return authRequest("/request-password-reset", {
    email: email.trim(),
    redirectTo: new URL(redirectTo, window.location.origin).toString(),
  });
}

export async function resetPassword(token, newPassword) {
  return authRequest("/reset-password", { token, newPassword });
}

export async function resendVerificationEmail(email, callbackURL = "/login") {
  return authRequest("/send-verification-email", {
    email: email.trim(),
    callbackURL: new URL(callbackURL, window.location.origin).toString(),
  });
}

export async function apiRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: "include",
      headers: {
        ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...options.headers,
      },
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new Error("Cannot connect to GlassChat server. Check that the backend is running.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success === false) {
    throw new Error(result.message || result.error?.message || "Request failed. Please try again.");
  }
  return result;
}
