"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest, signOut } from "@/lib/auth";
import { useAuth } from "@/components/auth/SessionProvider";
import styles from "./profile.module.css";

export default function ProfilePage() {
  const { user: authUser } = useAuth();
  const [profile, setProfile] = useState({ name: "", username: "", bio: "", image: "", email: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/me")
      .then((result) => {
        if (active) setProfile({
          name: result.data.user.name ?? "",
          username: result.data.user.username ?? "",
          bio: result.data.user.bio ?? "",
          image: result.data.user.image ?? "",
          email: result.data.user.email ?? authUser?.email ?? "",
        });
      })
      .catch((requestError) => active && setError(requestError.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [authUser?.email]);

  function updateField(event) {
    const { name, value } = event.target;
    setProfile((current) => ({ ...current, [name]: value }));
  }

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const result = await apiRequest("/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: profile.name,
          username: profile.username || undefined,
          bio: profile.bio || null,
          image: profile.image || null,
        }),
      });
      setProfile((current) => ({
        ...current,
        ...result.data.user,
        name: result.data.user.name ?? "",
        username: result.data.user.username ?? "",
        bio: result.data.user.bio ?? "",
        image: result.data.user.image ?? "",
        email: result.data.user.email ?? current.email ?? authUser?.email ?? "",
      }));
      setNotice("Your profile has been saved.");
    } catch (requestError) {
      setError(requestError.message || "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatar(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const data = new FormData();
      data.append("file", file);
      const result = await apiRequest("/uploads/image", { method: "POST", body: data });
      setProfile((current) => ({ ...current, image: result.data.url }));
      setNotice("Image uploaded. Save your profile to apply it.");
    } catch (requestError) {
      setError(requestError.message || "Image upload failed. Check your storage configuration.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  const initials = (profile.name || authUser?.name || "G").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  return (
    <main className={styles.page}>
      <div className={styles.ambient} />
      <header className={styles.header}>
        <Link href="/" className={styles.brand}><span className={styles.brandMark}>G</span>GlassChat</Link>
        <nav><Link href="/">Back to chats</Link><button type="button" onClick={signOut}>Log out</button></nav>
      </header>
      <section className={styles.card}>
        <div className={styles.heading}><span>ACCOUNT SETTINGS</span><h1>Your profile</h1><p>Manage the details people see when they connect with you.</p></div>
        {!authUser?.emailVerified && <p className={styles.verifyNotice}>Your email address is not verified yet. <Link href="/verify-email">Resend verification email</Link>.</p>}
        {loading ? <p className={styles.message}>Loading your profile…</p> : (
          <form onSubmit={handleSave}>
            <div className={styles.avatarRow}>
              <div className={styles.avatar}>{profile.image ? <img src={profile.image} alt="Profile" /> : initials}</div>
              <label className={styles.upload}> {uploading ? "Uploading…" : "Change photo"} <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleAvatar} disabled={uploading} /></label>
              <span>JPG, PNG, WEBP or GIF · Max 10 MB</span>
            </div>
            <label className={styles.field}>Full name<input name="name" value={profile.name} onChange={updateField} required minLength={1} maxLength={80} /></label>
            <label className={styles.field}>Username<input name="username" value={profile.username} onChange={updateField} placeholder="your_username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" /><small>3–24 letters, numbers or underscores.</small></label>
            <label className={styles.field}>Email address<input value={profile.email} readOnly /><small>Email address is managed by your authentication provider.</small></label>
            <label className={styles.field}>About you<textarea name="bio" value={profile.bio} onChange={updateField} maxLength={160} rows={4} placeholder="A little about yourself…" /><small>{(profile.bio ?? "").length}/160</small></label>
            {notice && <p className={styles.notice} role="status">{notice}</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.save} type="submit" disabled={saving || uploading}>{saving ? "Saving changes…" : "Save changes"}</button>
          </form>
        )}
      </section>
    </main>
  );
}
