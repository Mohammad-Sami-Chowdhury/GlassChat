"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getSession } from "@/lib/auth";

const SessionContext = createContext({ session: null, user: null, loading: true, refreshSession: async () => {} });
const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password", "/reset-password", "/verify-email"];

export function SessionProvider({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refreshSession = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getSession();
      setSession(result?.session ? result : null);
      return result?.session ? result : null;
    } catch (requestError) {
      setError(requestError.message || "Unable to check your session.");
      setSession(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refreshSession(); }, [refreshSession]);

  const isPublicPath = PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(path + "/"));

  useEffect(() => {
    if (loading) return;
    if (!session && !isPublicPath) router.replace("/login");
    if (session && (pathname === "/login" || pathname === "/signup")) router.replace("/");
  }, [loading, pathname, router, session, isPublicPath]);

  const value = useMemo(() => ({
    session,
    user: session?.user || null,
    loading,
    error,
    refreshSession,
  }), [session, loading, error, refreshSession]);

  // Public auth pages must remain visible while the optional session check runs.
  if (loading && !isPublicPath) {
    return <main className="session-loading" aria-live="polite"><span className="session-spinner" />Checking your GlassChat session…</main>;
  }
  if (!session && !isPublicPath) {
    if (error) {
      return (
        <main className="session-loading" role="alert">
          <p>Could not check your GlassChat session: {error}</p>
          <button type="button" onClick={refreshSession}>Try again</button>
        </main>
      );
    }
    return <main className="session-loading" aria-live="polite"><span className="session-spinner" />Redirecting to sign in…</main>;
  }

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useAuth() {
  return useContext(SessionContext);
}
