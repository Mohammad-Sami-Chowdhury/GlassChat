"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { signInWithEmail, signInWithGoogle } from "@/lib/auth";
import styles from "../auth.module.css";
import { useEffect } from "react";
import { getSession } from "@/lib/auth";

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");
  const [googleLoading, setGoogleLoading] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => { getSession().then((result) => { if (result?.session) window.location.replace("/"); }).catch(() => {}); }, []);

  async function handleGoogleSignIn() {
    setNotice("");
    setGoogleLoading(true);
    try {
      await signInWithGoogle("/");
    } catch (error) {
      setNotice(error.message || "Google sign-in could not be started.");
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setNotice("");
    setLoading(true);
    const form = new FormData(event.currentTarget);
    try {
      await signInWithEmail({
        email: form.get("email"),
        password: form.get("password"),
        rememberMe: form.get("remember") === "on",
        callbackURL: "/",
      });
    } catch (error) {
      setNotice(error.message || "Unable to log in. Please try again.");
      setLoading(false);
    }
  }

  return (
    <AuthShell mode="login" title="Welcome back" subtitle="Log in to pick up right where your conversations left off.">
      <div className={styles.form}>
        <button className={styles.googleButton} type="button" onClick={handleGoogleSignIn} disabled={googleLoading || loading}>
          <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.72 7.18l7.62 5.91c4.45-4.11 7.14-10.17 7.14-17.56Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.89l-7.62-5.91c-2.12 1.42-4.84 2.27-8.28 2.27-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>
          {googleLoading ? "Connecting to Google…" : "Continue with Google"}
        </button>
        <div className={styles.divider}><span>or continue with email</span></div>
        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={styles.field}>
            <span>Email address</span>
            <input type="email" name="email" autoComplete="email" placeholder="you@example.com" required />
          </label>
          <label className={styles.field}>
            <span>Password</span>
            <span className={styles.passwordWrap}>
              <input type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" placeholder="Enter your password" required minLength={10} />
              <button type="button" className={styles.showPassword} onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button>
            </span>
          </label>
          <div className={styles.formOptions}>
            <label className={styles.checkLabel}><input type="checkbox" name="remember" defaultChecked /> <span>Remember me</span></label>
            <Link className={styles.mutedNote} href="/forgot-password">Forgot password?</Link>
          </div>
          <button className={styles.submit} type="submit" disabled={loading || googleLoading}>
            {loading ? "Logging in…" : <>Log in <span aria-hidden="true">→</span></>}
          </button>
        </form>
        {notice && <p className={styles.notice} role="alert">{notice}</p>}
        <p className={styles.legal}>By continuing, you agree to use GlassChat respectfully and keep your account secure.</p>
        <p className={styles.backLink}><Link href="/verify-email">Need a verification email?</Link></p>
      </div>
      <p className={styles.backLink}><Link href="/">← Back to chat preview</Link></p>
    </AuthShell>
  );
}
