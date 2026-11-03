import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type AccountMode = "customer" | "provider";

function modeStorageKey(userId: string): string {
  return `skill-scout:active-mode:${userId}`;
}

export async function getCurrentAccountRoles(): Promise<string[]> {
  const { data, error } = await supabase.rpc("get_current_account_roles");
  if (error) {
    throw error;
  }
  return data ?? [];
}

export async function hasProviderAdminAccess(): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_provider_admin");
  if (error) {
    throw error;
  }
  return data === true;
}

export async function getActiveAccountMode(
  userId: string,
  roles?: string[],
  preferredMode?: AccountMode
): Promise<AccountMode> {
  const savedMode = await AsyncStorage.getItem(modeStorageKey(userId));
  if (savedMode === "provider" || (!savedMode && preferredMode === "provider")) {
    const availableRoles = roles ?? (await getCurrentAccountRoles());
    if (availableRoles.includes("provider")) {
      if (!savedMode) {
        await AsyncStorage.setItem(modeStorageKey(userId), "provider");
      }
      return "provider";
    }
  }
  return "customer";
}

export async function setActiveAccountMode(
  userId: string,
  mode: AccountMode
): Promise<void> {
  if (mode === "provider") {
    const { error } = await supabase.rpc("request_provider_access");
    if (error) {
      throw error;
    }
  }
  await AsyncStorage.setItem(modeStorageKey(userId), mode);
}

export async function navigateToAccountHome(user: User): Promise<void> {
  if (await hasProviderAdminAccess()) {
    router.replace("/(admin)");
    return;
  }
  const roles = await getCurrentAccountRoles();
  const preferredMode =
    user.user_metadata?.account_type === "provider" ? "provider" : "customer";
  const mode = await getActiveAccountMode(user.id, roles, preferredMode);
  router.replace(
    mode === "provider" && roles.includes("provider")
      ? "/(provider)/dashboard"
      : "/(customer)/home"
  );
}
