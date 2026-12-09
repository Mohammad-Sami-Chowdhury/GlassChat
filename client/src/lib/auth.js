"use client";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\\/$/, "");
const AUTH_URL = `${new URL(API_URL).origin}/api/auth`;

export async function signInWithGoogle(callbackURL = "/") {
  const response = await fetch(`${AUTH_URL}/sign-in/social`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      provider: "google",
      callbackURL: new URL(callbackURL, window.location.origin).toString(),
    }),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.url) {
    throw new Error(result.message || result.error?.message || "Unable to start Google sign-in. Please try again.");
  }

  window.location.assign(result.url);
}
