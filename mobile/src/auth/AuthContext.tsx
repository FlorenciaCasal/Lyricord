import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import * as api from "../api/client";
import { identifyRevenueCatUser, resetRevenueCatUser } from "../billing/revenueCat";
import type { PremiumStatus, User } from "../types";

type AuthContextValue = {
  status: "loading" | "authenticated" | "unauthenticated";
  user: User | null;
  premium: PremiumStatus | null;
  refreshPremium: () => Promise<PremiumStatus>;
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

  useEffect(() => {
    void api.getPendingDeletedAccountOwner().then(setDeletedAccountOwnerId);
    return api.onAccountDeleted((ownerUserId) => {
      setDeletedAccountOwnerId(ownerUserId);
      setUser(null);
      setPremium(null);
      setStatus("unauthenticated");
      void safelyResetRevenueCatUser();
    });
  }, []);

  useEffect(() => {
    api.restoreSession()
      .then((session) => {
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
    async refreshPremium() {
      const status = await api.getPremiumStatus();
      setPremium(status);
      return status;
    },
    async signIn(email, password) {
      const session = await api.login(email, password);
      await safelyIdentifyRevenueCatUser(session.user.id);
      setUser(session.user);
      setPremium(session.premium);
      setStatus("authenticated");
    },
    async signUp(email, password, confirmPassword, acceptTerms) {
      const session = await api.register(email, password, confirmPassword, acceptTerms);
      await safelyIdentifyRevenueCatUser(session.user.id);
      setUser(session.user);
      setPremium(session.premium);
      setStatus("authenticated");
    },
    async signOut() {
      await safelyResetRevenueCatUser();
      await api.logout();
      setUser(null);
      setPremium(null);
      setStatus("unauthenticated");
    },
    async deleteAccount(password) {
      await api.deleteAccount(password);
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
