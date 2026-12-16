"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as authService from "@/services/authService";
import * as profileService from "@/services/profileService";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: "loading", user: null });

  useEffect(() => {
    let cancelled = false;
    authService
      .getCurrentUser()
      .then((user) => {
        if (!cancelled) setState({ status: user ? "authenticated" : "unauthenticated", user });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "unauthenticated", user: null });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (credentials) => {
    const user = await authService.signIn(credentials);
    setState({ status: "authenticated", user });
    return user;
  }, []);

  const signUp = useCallback(async (data) => {
    const user = await authService.signUp(data);
    setState({ status: "authenticated", user });
    return user;
  }, []);

  const requestOtp = useCallback((payload) => authService.requestOtp(payload), []);

  const verifyOtp = useCallback(async (payload) => {
    const user = await authService.verifyOtp(payload);
    setState({ status: "authenticated", user });
    return user;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await authService.signOut();
    } finally {
      setState({ status: "unauthenticated", user: null });
    }
  }, []);

  const updateProfile = useCallback(async (patch) => {
    const updated = await profileService.updateProfile(patch);
    setState((current) =>
      current.user
        ? { ...current, user: { ...updated, preferences: current.user.preferences } }
        : current
    );
    return updated;
  }, []);

  const savePreferences = useCallback(async (patch) => {
    const updated = await profileService.updatePreferences(patch);
    setState((current) =>
      current.user
        ? {
            ...current,
            user: { ...current.user, preferences: { ...current.user.preferences, ...updated.preferences } },
          }
        : current
    );
    return updated;
  }, []);

  const completeOnboarding = useCallback(() => updateProfile({ onboardingCompleted: true }), [updateProfile]);

  const value = useMemo(
    () => ({
      status: state.status,
      user: state.user,
      isAuthenticated: state.status === "authenticated",
      signIn,
      signUp,
      requestOtp,
      verifyOtp,
      signOut,
      updateProfile,
      savePreferences,
      completeOnboarding,
    }),
    [state, signIn, signUp, requestOtp, verifyOtp, signOut, updateProfile, savePreferences, completeOnboarding]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
