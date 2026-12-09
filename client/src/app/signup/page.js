"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { signInWithGoogle, signUpWithEmail } from "@/lib/auth";
import styles from "../auth.module.css";

export default function SignupPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");
  const [googleLoading, setGoogleLoading] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleGoogleSignIn() {
    setNotice("");
    setGoogleLoading(true);
    try {
      await signInWithGoogle("/");
    } catch (error) {
      setNotice(error.message || "Google sign-up could not be started.");
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setNotice("");
    const form = new FormData(formElement);
    const password = form.get("password");
    if (password !== form.get("confirmPassword")) {
      setNotice("Your passwords do not match. Please check and try again.");
      return;
    }

    setLoading(true);
    try {
      await signUpWithEmail({
        name: form.get("name"),
        email: form.get("email"),
        password,
        callbackURL: "/login",
      });
      setNotice("Your account has been created. Please check your email and verify your address before logging in.");
      formElement.reset();
    } catch (error) {
      setNotice(error.message || "Unable to create your account. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell mode="signup" title="Create your account" subtitle="A more thoughtful space for your everyday conversations.">
      <div className={styles.form}>
        <button className={styles.googleButton} type="button" onClick={handleGoogleSignIn} disabled={googleLoading || loading}>
          <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.72 7.18l7.62 5.91c4.45-4.11 7.14-10.17 7.14-17.56Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.89l-7.62-5.91c-2.12 1.42-4.84 2.27-8.28 2.27-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>
          {googleLoading ? "Connecting to Google…" : "Continue with Google"}
        </button>
        <div className={styles.divider}><span>or sign up with email</span></div>
        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={styles.field}><span>Full name</span><input type="text" name="name" autoComplete="name" placeholder="Your name" required minLength={2} /></label>
          <label className={styles.field}><span>Email address</span><input type="email" name="email" autoComplete="email" placeholder="you@example.com" required /></label>
          <label className={styles.field}>
            <span>Password</span>
            <span className={styles.passwordWrap}>
              <input type={showPassword ? "text" : "password"} name="password" autoComplete="new-password" placeholder="At least 10 characters" required minLength={10} maxLength={128} />
              <button type="button" className={styles.showPassword} onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button>
            </span>
          </label>
          <label className={styles.field}><span>Confirm password</span><input type="password" name="confirmPassword" autoComplete="new-password" placeholder="Enter your password again" required minLength={10} maxLength={128} /></label>
          <label className={styles.checkLabel + " " + styles.terms}><input type="checkbox" name="terms" required /><span>I agree to the <span className={styles.termsText}>Terms of Service</span> and <span className={styles.termsText}>Privacy Policy</span>.</span></label>
          <button className={styles.submit} type="submit" disabled={loading || googleLoading}>
            {loading ? "Creating account…" : <>Create account <span aria-hidden="true">→</span></>}
          </button>
        </form>
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        <p className={styles.legal}>Your details stay yours. We’ll only use your information to provide your GlassChat account.</p>
      </div>
      <p className={styles.backLink}><Link href="/">← Back to chat preview</Link></p>
    </AuthShell>
  );
}
