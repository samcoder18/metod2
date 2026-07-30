import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { api, clearTokens, getAccessToken, setTokens } from "../api/client";
import type { ProfileOut, TokenPair } from "../api/types";

interface AuthContextValue {
  profile: ProfileOut | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => void;
  reload: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<ProfileOut | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setProfile(await api<ProfileOut>("/me"));
  }, []);

  useEffect(() => {
    if (!getAccessToken()) {
      setLoading(false);
      return;
    }
    api<ProfileOut>("/me")
      .then(setProfile)
      .catch(() => clearTokens())
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const t = await api<TokenPair>("/auth/login", { body: { email, password }, auth: false });
    setTokens(t.access_token, t.refresh_token);
    await reload();
  }, [reload]);

  const register = useCallback(async (email: string, password: string) => {
    const t = await api<TokenPair>("/auth/register", { body: { email, password }, auth: false });
    setTokens(t.access_token, t.refresh_token);
    await reload();
  }, [reload]);

  const logout = useCallback(() => {
    clearTokens();
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider value={{ profile, loading, login, register, logout, reload }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}
