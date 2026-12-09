"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { requestPasswordReset } from "@/lib/auth";
import styles from "../auth.module.css";

export default function ForgotPasswordPage() {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = new FormData(form).get("email");
    setNotice("");
    setError("");
    setLoading(true);
    try {
      await requestPasswordReset(email);
      setNotice("If an account exists for that email, a password reset link will be sent shortly. Check your inbox and spam folder.");
      form.reset();
    } catch (requestError) {
      setError(requestError.message || "Could not request a password reset.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell mode="login" title="Reset your password" subtitle="We’ll email you a secure link to choose a new password.">
      <div className={styles.form}>
        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={styles.field}><span>Email address</span><input type="email" name="email" autoComplete="email" placeholder="you@example.com" required /></label>
          <button className={styles.submit} type="submit" disabled={loading}>{loading ? "Sending link…" : "Send reset link →"}</button>
        </form>
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        {error && <p className={styles.notice} role="alert">{error}</p>}
        <p className={styles.backLink}><Link href="/login">← Back to login</Link></p>
      </div>
    </AuthShell>
  );
}
