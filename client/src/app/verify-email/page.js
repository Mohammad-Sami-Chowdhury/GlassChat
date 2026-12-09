"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { resendVerificationEmail } from "@/lib/auth";
import styles from "../auth.module.css";

export default function VerifyEmailPage() {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = new FormData(form).get("email");
    setLoading(true);
    setNotice("");
    setError("");
    try {
      await resendVerificationEmail(email);
      setNotice("If the account needs verification, a new verification email will be sent. Check your inbox and spam folder.");
      form.reset();
    } catch (requestError) {
      setError(requestError.message || "Could not resend the verification email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell mode="login" title="Verify your email" subtitle="Confirm your email address to finish setting up your GlassChat account.">
      <div className={styles.form}>
        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={styles.field}><span>Email address</span><input type="email" name="email" autoComplete="email" required placeholder="you@example.com" /></label>
          <button className={styles.submit} type="submit" disabled={loading}>{loading ? "Sending…" : "Resend verification email →"}</button>
        </form>
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        {error && <p className={styles.notice} role="alert">{error}</p>}
        <p className={styles.backLink}><Link href="/login">← Back to login</Link></p>
      </div>
    </AuthShell>
  );
}
