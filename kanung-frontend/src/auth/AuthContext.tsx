import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ApiError, apiFetch, setPasswordChangeHandler, setSessionLostHandler } from "../lib/api.ts";
import type { SessionUser } from "./menu.ts";

type AuthState =
  | { status: "loading"; user: null }
  | { status: "offline"; user: null }
  | { status: "signedOut"; user: null }
  | { status: "signedIn"; user: SessionUser };

interface AuthValue {
  status: AuthState["status"];
  user: SessionUser | null;
  /** Short message for the login page, e.g. after a session ended mid-use. */
  notice: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Changes the signed-in user's password; the server answers with the updated user. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  /** Asks the server again who is signed in (used by the offline Retry button). */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

// The session lives only in the HttpOnly cookie; this keeps just the user in React state.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading", user: null });
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setState({ status: "loading", user: null });
    try {
      setState({ status: "signedIn", user: await apiFetch<SessionUser>("/api/auth/me") });
    } catch (error) {
      const offline = error instanceof ApiError && error.code === "NETWORK_ERROR";
      setState({ status: offline ? "offline" : "signedOut", user: null });
    }
  }, []);

  useEffect(() => {
    void refresh();
    setSessionLostHandler(() => {
      setNotice("Please sign in again.");
      setState({ status: "signedOut", user: null });
    });
    // The server says a password change is pending: mark it so RequireAuth sends the user to /admin/password.
    setPasswordChangeHandler(() =>
      setState((s) => (s.status === "signedIn" ? { ...s, user: { ...s.user, mustChangePassword: true } } : s)),
    );
    return () => {
      setSessionLostHandler(null);
      setPasswordChangeHandler(null);
    };
  }, [refresh]);

  // The password may have been changed in another tab: re-check quietly when this tab comes back.
  // Quiet on purpose: refresh() shows "Loading…", which would unmount the form and lose what was typed.
  const pending = state.user?.mustChangePassword === true;
  useEffect(() => {
    if (!pending) return;
    const recheck = () => {
      if (document.visibilityState !== "visible") return;
      apiFetch<SessionUser>("/api/auth/me")
        .then((user) => setState({ status: "signedIn", user }))
        .catch(() => undefined);
    };
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", recheck);
    return () => {
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [pending]);

  const login = useCallback(async (email: string, password: string) => {
    const user = await apiFetch<SessionUser>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setNotice(null);
    setState({ status: "signedIn", user });
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const user = await apiFetch<SessionUser>("/api/auth/password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    setState({ status: "signedIn", user });
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch<void>("/api/auth/logout", { method: "POST" });
    } finally {
      // Signed out locally even if the request failed, so protected data is hidden right away.
      setState({ status: "signedOut", user: null });
    }
  }, []);

  return (
    <AuthContext.Provider value={{ status: state.status, user: state.user, notice, login, logout, changePassword, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs with its provider
export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
