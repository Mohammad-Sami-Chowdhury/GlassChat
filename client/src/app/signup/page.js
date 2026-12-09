"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import styles from "../auth.module.css";

export default function SignupPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("password") !== form.get("confirmPassword")) {
      setNotice("Your passwords do not match. Please check and try again.");
      return;
    }
    setNotice("Sign up is a visual preview for now. Authentication is not connected yet.");
  }

  return (
    <AuthShell mode="signup" title="Create your account" subtitle="A more thoughtful space for your everyday conversations.">
      <form className={styles.form} onSubmit={handleSubmit}>
        <label className={styles.field}>
          <span>Full name</span>
          <input type="text" name="name" autoComplete="name" placeholder="Your name" required minLength={2} />
        </label>

        <label className={styles.field}>
          <span>Email address</span>
          <input type="email" name="email" autoComplete="email" placeholder="you@example.com" required />
        </label>

        <label className={styles.field}>
          <span>Password</span>
          <span className={styles.passwordWrap}>
            <input type={showPassword ? "text" : "password"} name="password" autoComplete="new-password" placeholder="At least 8 characters" required minLength={8} />
            <button type="button" className={styles.showPassword} onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
        </label>

        <label className={styles.field}>
          <span>Confirm password</span>
          <input type="password" name="confirmPassword" autoComplete="new-password" placeholder="Enter your password again" required minLength={8} />
        </label>

        <label className={styles.checkLabel + " " + styles.terms}>
          <input type="checkbox" name="terms" required />
          <span>I agree to the <span className={styles.termsText}>Terms of Service</span> and <span className={styles.termsText}>Privacy Policy</span>.</span>
        </label>

        <button className={styles.submit} type="submit">Create account <span aria-hidden="true">→</span></button>
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        <p className={styles.legal}>Your details stay yours. We’ll only use your information to provide your GlassChat account.</p>
      </form>
      <p className={styles.backLink}><Link href="/">← Back to chat preview</Link></p>
    </AuthShell>
  );
}
