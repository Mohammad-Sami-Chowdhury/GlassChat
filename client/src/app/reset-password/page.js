"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { resetPassword } from "@/lib/auth";
import styles from "../auth.module.css";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token") || "";
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const password = values.get("password");
    if (password !== values.get("confirmPassword")) {
      setError("Your passwords do not match.");
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await resetPassword(token, password);
      setNotice("Your password has been updated. You can now log in with your new password.");
      form.reset();
      window.setTimeout(() => router.replace("/login"), 1600);
    } catch (requestError) {
      setError(requestError.message || "This reset link may have expired. Request a new one.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell mode="login" title="Choose a new password" subtitle="Use a strong password you haven’t used elsewhere.">
      <div className={styles.form}>
        {!token ? <p className={styles.notice} role="alert">This password reset link is missing its token. Request a new link.</p> : (
          <form className={styles.form} onSubmit={handleSubmit}>
            <label className={styles.field}><span>New password</span><input type="password" name="password" autoComplete="new-password" minLength={10} maxLength={128} required placeholder="At least 10 characters" /></label>
            <label className={styles.field}><span>Confirm new password</span><input type="password" name="confirmPassword" autoComplete="new-password" minLength={10} maxLength={128} required placeholder="Enter it again" /></label>
            <button className={styles.submit} type="submit" disabled={loading}>{loading ? "Updating…" : "Update password →"}</button>
          </form>
        )}
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        {error && <p className={styles.notice} role="alert">{error}</p>}
        <p className={styles.backLink}><Link href="/forgot-password">Request another reset link</Link></p>
      </div>
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<main className="session-loading">Loading secure reset form…</main>}><ResetPasswordForm /></Suspense>;
}
