import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ApiError, apiFetch, setSessionLostHandler } from "../lib/api.ts";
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
    return () => setSessionLostHandler(null);
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const user = await apiFetch<SessionUser>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setNotice(null);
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
    <AuthContext.Provider value={{ status: state.status, user: state.user, notice, login, logout, refresh }}>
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
