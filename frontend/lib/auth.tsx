"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { clearStoredToken, getStoredToken, setStoredToken } from "@/lib/auth-storage";
import type { LoginInput, RegisterInput, Role, UserOut } from "@/lib/types";

interface AuthContextValue {
  user: UserOut | null;
  role: Role | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (input: LoginInput) => Promise<UserOut>;
  register: (input: RegisterInput) => Promise<UserOut>;
  logout: () => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<UserOut | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const queryClient = useQueryClient();
  const router = useRouter();

  React.useEffect(() => {
    let active = true;
    const token = getStoredToken();
    if (!token) {
      queueMicrotask(() => {
        if (active) setIsLoading(false);
      });
      return () => {
        active = false;
      };
    }
    api.auth
      .me()
      .then((me) => {
        if (active) setUser(me);
      })
      .catch(() => {
        clearStoredToken();
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = React.useCallback(async (input: LoginInput) => {
    const res = await api.auth.login(input);
    setStoredToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = React.useCallback(async (input: RegisterInput) => {
    return api.auth.register(input);
  }, []);

  const logout = React.useCallback(() => {
    clearStoredToken();
    setUser(null);
    queryClient.clear();
    router.push("/login");
  }, [queryClient, router]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      role: user?.role ?? null,
      isLoading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
    }),
    [user, isLoading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

export function RequireRole({
  role,
  children,
}: {
  role: Role;
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    if (!isLoading && user && user.role !== role) {
      toast.error("You do not have access to this page.");
      router.replace("/dashboard");
    }
  }, [isLoading, user, role, router]);

  if (isLoading || !user || user.role !== role) {
    return null;
  }

  return <>{children}</>;
}
