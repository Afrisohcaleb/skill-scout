import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

const rememberSessionKey = "skill-scout:remember-session";
const inMemoryAuthStorage = new Map<string, string>();

const authStorage = {
  async getItem(key: string) {
    const rememberSession = await AsyncStorage.getItem(rememberSessionKey);
    if (rememberSession === "false") {
      return inMemoryAuthStorage.get(key) ?? null;
    }

    return AsyncStorage.getItem(key);
  },
  async setItem(key: string, value: string) {
    const rememberSession = await AsyncStorage.getItem(rememberSessionKey);
    if (rememberSession === "false") {
      inMemoryAuthStorage.set(key, value);
      return;
    }

    inMemoryAuthStorage.delete(key);
    await AsyncStorage.setItem(key, value);
  },
  async removeItem(key: string) {
    inMemoryAuthStorage.delete(key);
    await AsyncStorage.removeItem(key);
  },
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const supabaseKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Set EXPO_PUBLIC_SUPABASE_URL and either EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY or EXPO_PUBLIC_SUPABASE_ANON_KEY."
  );
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: authStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: "pkce",
  },
});

export async function getRememberSessionPreference(): Promise<boolean> {
  return (await AsyncStorage.getItem(rememberSessionKey)) !== "false";
}

export async function setRememberSessionPreference(
  rememberSession: boolean
): Promise<void> {
  if (!rememberSession) {
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw error;
    }
  }

  await AsyncStorage.setItem(rememberSessionKey, String(rememberSession));
}
