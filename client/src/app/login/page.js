"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import styles from "../auth.module.css";

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    setNotice("Login is a visual preview for now. Authentication is not connected yet.");
  }

  return (
    <AuthShell mode="login" title="Welcome back" subtitle="Log in to pick up right where your conversations left off.">
      <form className={styles.form} onSubmit={handleSubmit}>
        <label className={styles.field}>
          <span>Email address</span>
          <input type="email" name="email" autoComplete="email" placeholder="you@example.com" required />
        </label>

        <label className={styles.field}>
          <span>Password</span>
          <span className={styles.passwordWrap}>
            <input type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" placeholder="Enter your password" required minLength={8} />
            <button type="button" className={styles.showPassword} onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
        </label>

        <div className={styles.formOptions}>
          <label className={styles.checkLabel}><input type="checkbox" name="remember" /> <span>Remember me</span></label>
          <span className={styles.mutedNote}>Forgot password?</span>
        </div>

        <button className={styles.submit} type="submit">Log in <span aria-hidden="true">→</span></button>
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        <p className={styles.legal}>By continuing, you agree to use GlassChat respectfully and keep your account secure.</p>
      </form>
      <p className={styles.backLink}><Link href="/">← Back to chat preview</Link></p>
    </AuthShell>
  );
}
