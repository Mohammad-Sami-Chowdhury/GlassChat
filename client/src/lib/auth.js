"use client";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");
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
  } catch {
    throw new Error("Cannot connect to GlassChat server. Check that the backend is running.");
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.error) {
    throw new Error(
      result.message ||
      result.error?.message ||
      result.error ||
      "Authentication failed. Please try again."
    );
  }
  return result;
}

export async function signInWithGoogle(callbackURL = "/") {
  const result = await authRequest("/sign-in/social", {
    provider: "google",
    callbackURL: new URL(callbackURL, window.location.origin).toString(),
  });

  if (!result.url) {
    throw new Error("Google sign-in could not be started. Please try again.");
  }
  window.location.assign(result.url);
}

export async function signInWithEmail({ email, password, rememberMe = true, callbackURL = "/" }) {
  const result = await authRequest("/sign-in/email", {
    email: email.trim(),
    password,
    rememberMe,
    callbackURL: new URL(callbackURL, window.location.origin).toString(),
  });

  if (!result.token && !result.session) {
    throw new Error("Login could not be completed. Please verify your email address.");
  }
  window.location.assign(new URL(callbackURL, window.location.origin).toString());
  return result;
}

export async function signUpWithEmail({ name, email, password, callbackURL = "/" }) {
  return authRequest("/sign-up/email", {
    name: name.trim(),
    email: email.trim(),
    password,
    callbackURL: new URL(callbackURL, window.location.origin).toString(),
  });
}
