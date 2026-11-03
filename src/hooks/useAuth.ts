import { useCallback, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "../services/supabase";
import {
  getAuthErrorMessage,
  getProfileFromUser,
  sendPasswordReset,
  signInWithEmail as authenticateWithEmail,
} from "../services/auth";
import type { AuthResponse, UserProfile } from "../types/auth.types";

interface UseAuthReturn {
  user: User | null;
  session: Session | null;
  userProfile: UserProfile | null;
  loading: boolean;
  error: string | null;
  signInWithEmail: (email: string, password: string) => Promise<AuthResponse>;
  signUpWithEmail: (
    email: string,
    password: string,
    userData?: Partial<UserProfile>
  ) => Promise<AuthResponse>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  refreshSession: () => Promise<void>;
}

export function useAuth(): UseAuthReturn {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const userProfile = user ? getProfileFromUser(user) : null;

  const applySession = useCallback((nextSession: Session | null) => {
    setSession(nextSession);
    setUser(nextSession?.user ?? null);
  }, []);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: sessionError } = await supabase.auth.refreshSession();
      if (sessionError) {
        throw sessionError;
      }
      applySession(data.session);
    } catch (authError) {
      const message = getAuthErrorMessage(authError, "login");
      setError(message);
      throw authError;
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  const initializeSession = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        throw sessionError;
      }
      applySession(data.session);
    } catch (authError) {
      setError(getAuthErrorMessage(authError, "login"));
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      applySession(nextSession);
    });

    void initializeSession();
    return () => data.subscription.unsubscribe();
  }, [applySession, initializeSession]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthResponse> => {
      setLoading(true);
      setError(null);
      try {
        const response = await authenticateWithEmail(email, password);
        applySession(response.session);
        return response;
      } catch (authError) {
        setError(getAuthErrorMessage(authError, "login"));
        throw authError;
      } finally {
        setLoading(false);
      }
    },
    [applySession]
  );

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      userData?: Partial<UserProfile>
    ): Promise<AuthResponse> => {
      setLoading(true);
      setError(null);
      try {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: {
              full_name: userData?.full_name,
              phone_number: userData?.phone_number,
            },
          },
        });
        if (signUpError) {
          throw signUpError;
        }

        applySession(data.session);
        return { user: data.user, session: data.session };
      } catch (authError) {
        setError(getAuthErrorMessage(authError, "register"));
        throw authError;
      } finally {
        setLoading(false);
      }
    },
    [applySession]
  );

  const signOut = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        throw signOutError;
      }
      applySession(null);
    } catch (authError) {
      setError(getAuthErrorMessage(authError, "login"));
      throw authError;
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  const resetPassword = useCallback(
    async (email: string) => {
      setLoading(true);
      setError(null);
      try {
        await sendPasswordReset(email);
      } catch (authError) {
        setError(getAuthErrorMessage(authError, "reset"));
        throw authError;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const updateProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      if (!user) {
        throw new Error("Sign in before updating your profile.");
      }

      setLoading(true);
      setError(null);
      try {
        const metadata: Partial<{
          full_name: string;
          phone_number: string;
        }> = {};
        if (updates.full_name !== undefined) {
          metadata.full_name = updates.full_name;
        }
        if (updates.phone_number !== undefined) {
          metadata.phone_number = updates.phone_number;
        }
        const { data, error: updateError } = await supabase.auth.updateUser({
          data: metadata,
        });
        if (updateError) {
          throw updateError;
        }
        setUser(data.user);
      } catch (authError) {
        setError(getAuthErrorMessage(authError, "login"));
        throw authError;
      } finally {
        setLoading(false);
      }
    },
    [user]
  );

  return {
    user,
    session,
    userProfile,
    loading,
    error,
    signInWithEmail,
    signUpWithEmail,
    signOut,
    resetPassword,
    updateProfile,
    refreshSession,
  };
}
