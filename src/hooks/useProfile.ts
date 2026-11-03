import { useCallback, useEffect, useState } from "react";
import type { UserProfile } from "../types/auth.types";
import { getAuthErrorMessage, getProfileFromUser } from "../services/auth";
import { supabase } from "../services/supabase";

interface UseProfileReturn {
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export function useProfile(): UseProfileReturn {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        throw sessionError;
      }
      setProfile(data.session ? getProfileFromUser(data.session.user) : null);
    } catch (authError) {
      setError(getAuthErrorMessage(authError, "login"));
      throw authError;
    } finally {
      setLoading(false);
    }
  }, []);

  const updateProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      setLoading(true);
      setError(null);
      try {
        const metadata: Record<string, unknown> = {};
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
        setProfile(getProfileFromUser(data.user));
      } catch (authError) {
        setError(getAuthErrorMessage(authError, "login"));
        throw authError;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void refreshProfile().catch((authError: unknown) => {
      setError(getAuthErrorMessage(authError, "login"));
    });
  }, [refreshProfile]);

  return { profile, loading, error, updateProfile, refreshProfile };
}
