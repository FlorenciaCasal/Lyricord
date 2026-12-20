import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import * as api from "../api/client";
import { identifyRevenueCatUser, resetRevenueCatUser } from "../billing/revenueCat";
import type { PremiumStatus, User } from "../types";

type AuthContextValue = {
  status: "loading" | "authenticated" | "unauthenticated";
  user: User | null;
  premium: PremiumStatus | null;
  refreshPremium: (reconcile?: boolean) => Promise<PremiumStatus>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, confirmPassword: string, acceptTerms: boolean) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  deletedAccountOwnerId: string | null;
  completeDeletedAccountCleanup: (ownerUserId: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function safelyIdentifyRevenueCatUser(userId: string) {
  await identifyRevenueCatUser(userId).catch((error) => {
    if (__DEV__) {
      console.log("[RevenueCat] identify failed.", {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });
}

async function safelyResetRevenueCatUser() {
  await resetRevenueCatUser().catch((error) => {
    if (__DEV__) {
      console.log("[RevenueCat] reset failed.", {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [premium, setPremium] = useState<PremiumStatus | null>(null);
  const [deletedAccountOwnerId, setDeletedAccountOwnerId] = useState<string | null>(null);
  const currentUserIdRef = useRef<string | null>(null);
  currentUserIdRef.current = user?.id ?? null;

  useEffect(() => {
    void api.getPendingDeletedAccountOwner().then(setDeletedAccountOwnerId);
    return api.onAccountDeleted((ownerUserId) => {
      setDeletedAccountOwnerId(ownerUserId);
      currentUserIdRef.current = null;
      setUser(null);
      setPremium(null);
      setStatus("unauthenticated");
      void safelyResetRevenueCatUser();
    });
  }, []);

  useEffect(() => {
    api.restoreSession()
      .then((session) => {
        currentUserIdRef.current = session?.user?.id ?? null;
        setUser(session?.user ?? null);
        setPremium(session?.premium ?? null);
        setStatus(session?.user ? "authenticated" : "unauthenticated");
        if (session?.user) {
          void safelyIdentifyRevenueCatUser(session.user.id);
        }
      })
      .catch(() => setStatus("unauthenticated"));
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    status,
    user,
    premium,
    deletedAccountOwnerId,
    async refreshPremium(reconcile = false) {
      const expectedUserId = user?.id;
      if (!expectedUserId) throw new Error("SESSION_CHANGED");
      const premiumStatus = await api.getPremiumStatus(reconcile);
      if (currentUserIdRef.current !== expectedUserId) throw new Error("SESSION_CHANGED");
      setPremium(premiumStatus);
      return premiumStatus;
    },
    async signIn(email, password) {
      const session = await api.login(email, password);
      await safelyIdentifyRevenueCatUser(session.user.id);
      currentUserIdRef.current = session.user.id;
      setUser(session.user);
      setPremium(session.premium);
      setStatus("authenticated");
    },
    async signUp(email, password, confirmPassword, acceptTerms) {
      const session = await api.register(email, password, confirmPassword, acceptTerms);
      await safelyIdentifyRevenueCatUser(session.user.id);
      currentUserIdRef.current = session.user.id;
      setUser(session.user);
      setPremium(session.premium);
      setStatus("authenticated");
    },
    async signOut() {
      await safelyResetRevenueCatUser();
      await api.logout();
      currentUserIdRef.current = null;
      setUser(null);
      setPremium(null);
      setStatus("unauthenticated");
    },
    async deleteAccount(password) {
      await api.deleteAccount(password);
      currentUserIdRef.current = null;
      await safelyResetRevenueCatUser();
      setUser(null);
      setPremium(null);
      setStatus("unauthenticated");
    },
    async completeDeletedAccountCleanup(ownerUserId) {
      await api.completeDeletedAccountCleanup(ownerUserId);
      setDeletedAccountOwnerId((current) => current === ownerUserId ? null : current);
    },
  }), [deletedAccountOwnerId, premium, status, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth debe usarse dentro de AuthProvider.");
  return value;
}
