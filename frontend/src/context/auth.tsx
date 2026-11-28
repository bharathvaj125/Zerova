import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api/client";
import { getSession, SESSION_EVENT, setSession } from "../lib/session";
import type { DemoAccount, SignUpRequest, User } from "../types";

interface Auth {
  user: User | null;
  /** Set when the session ended on its own, so the sign-in screen can say why. */
  notice: string | null;
  signIn: (username: string, password: string) => Promise<User>;
  signUp: (body: SignUpRequest) => Promise<User>;
  signOut: () => void;
  /** Switch straight to a demo account (used in presentations). */
  useDemo: (account: DemoAccount) => Promise<User>;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => getSession()?.user ?? null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const sync = (event: Event) => {
      setUser(getSession()?.user ?? null);
      setNotice((event as CustomEvent).detail === "expired" ? "Your session ended. Please sign in again." : null);
    };
    window.addEventListener(SESSION_EVENT, sync);
    return () => window.removeEventListener(SESSION_EVENT, sync);
  }, []);

  // a stored session may be stale (for example after the server restarts)
  useEffect(() => {
    if (getSession()) api.me().catch(() => {});
  }, []);

  const signIn = useCallback(async (username: string, password: string) => {
    const session = await api.signIn(username, password);
    setSession(session);
    return session.user;
  }, []);

  const signUp = useCallback(async (body: SignUpRequest) => {
    const session = await api.signUp(body);
    setSession(session);
    return session.user;
  }, []);

  const signOut = useCallback(() => setSession(null), []);

  const useDemo = useCallback(async (account: DemoAccount) => {
    const session = await api.signIn(account.username, account.password);
    setSession(null);
    setSession(session);
    return session.user;
  }, []);

  const value = useMemo(() => ({ user, notice, signIn, signUp, signOut, useDemo }), [user, notice, signIn, signUp, signOut, useDemo]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

/** The signed-in user, for pages that are only ever shown when signed in. */
export function useUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error("This page needs a signed-in user");
  return user;
}
