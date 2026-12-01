import { useAppTheme } from "../../src/theme/AppTheme";
import type { AppColors } from "../../src/theme/AppTheme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import type { User } from "@supabase/supabase-js";
import { CustomerBottomNav } from "../../src/components/customer/CustomerBottomNav";
import {
  getActiveAccountMode,
  getCurrentAccountRoles,
  hasProviderAdminAccess,
  setActiveAccountMode,
} from "../../src/services/accountRoles";
import { supabase } from "../../src/services/supabase";
import { BrandName } from "../../src/components/BrandName";
import type { ThemePreference } from "../../src/theme/AppTheme";

const LOCATION_KEY = "skill-scout:customer-location";
const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export default function CustomerProfileScreen() {
  const { colors, preference, setPreference } = useAppTheme();
  const styles = createStyles(colors);
  const [user, setUser] = useState<User | null>(null);
  const [locationLabel, setLocationLabel] = useState("Cameroon");
  const [activeMode, setActiveMode] = useState<"customer" | "provider">(
    "customer"
  );
  const [hasProviderRole, setHasProviderRole] = useState(false);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) {
          throw error;
        }
        const currentUser = data.session?.user;
        if (!currentUser) {
          router.replace("/(auth)/login");
          return;
        }
        if (await hasProviderAdminAccess()) {
          router.replace("/(admin)");
          return;
        }
        const roles = await getCurrentAccountRoles();
        if (!roles.includes("customer")) {
          router.replace("/(auth)/login");
          return;
        }
        const mode = await getActiveAccountMode(currentUser.id, roles);
        if (mode === "provider") {
          router.replace("/(provider)/dashboard");
          return;
        }
        const savedLocation = await AsyncStorage.getItem(LOCATION_KEY);
        let nextLocation = "Cameroon";
        if (savedLocation) {
          try {
            const parsed = JSON.parse(savedLocation) as {
              country?: string;
              region?: string;
              city?: string;
            };
            nextLocation = [
              parsed.city,
              parsed.region,
              parsed.country || "Cameroon",
            ]
              .filter(Boolean)
              .join(", ");
          } catch {
            await AsyncStorage.removeItem(LOCATION_KEY);
          }
        }
        if (active) {
          setUser(currentUser);
          setLocationLabel(nextLocation);
          setHasProviderRole(roles.includes("provider"));
          setActiveMode(mode);
        }
      } catch {
        if (active) {
          Alert.alert("Unable to load profile", "Please sign in again.");
          router.replace("/(auth)/login");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      Alert.alert("Unable to sign out", "Please try again.");
      return;
    }
    router.replace("/(auth)/login");
  };

  const switchMode = async () => {
    if (!user || switchingMode) {
      return;
    }
    setSwitchingMode(true);
    try {
      const nextMode =
        activeMode === "customer" ? "provider" : "customer";
      await setActiveAccountMode(user.id, nextMode);
      if (nextMode === "provider") {
        setHasProviderRole(true);
        router.replace("/(provider)/dashboard");
      } else {
        router.replace("/(customer)/home");
      }
    } catch {
      Alert.alert(
        "Mode switch failed",
        "We couldn't update your account mode. Please try again."
      );
    } finally {
      setSwitchingMode(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
      >
        <BrandName size="large" style={styles.brandLogo} />
        <Text style={styles.title}>Your profile</Text>
        <View style={styles.card}>
          <Text style={styles.name}>
            {user?.user_metadata?.full_name ||
              user?.user_metadata?.name ||
              "Customer"}
          </Text>
          <Text style={styles.detail}>{user?.email}</Text>
          <Text style={styles.locationLabel}>Selected service location</Text>
          <Text style={styles.detail}>{locationLabel}</Text>
          <Text style={styles.locationLabel}>Current mode</Text>
          <Text style={styles.detail}>
            {activeMode === "customer" ? "Customer Mode" : "Provider Mode"}
          </Text>
        </View>
        <View style={styles.appearanceSection}>
          <Text style={styles.locationLabel}>Appearance</Text>
          <View style={styles.themeOptions}>
            {THEME_OPTIONS.map((option) => {
              const selected = preference === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.themeOption,
                    selected && styles.themeOptionSelected,
                  ]}
                  onPress={() => {
                    void setPreference(option.value).catch(() => {
                      Alert.alert(
                        "Theme not saved",
                        "We couldn't save your appearance preference. Please try again."
                      );
                    });
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text
                    style={[
                      styles.themeOptionText,
                      selected && styles.themeOptionTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.appearanceHint}>
            {preference === "system"
              ? "Matches your device appearance."
              : `Using ${preference} appearance.`}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.modeButton}
          onPress={() => void switchMode()}
          disabled={switchingMode}
          accessibilityRole="button"
        >
          <Text style={styles.modeButtonText}>
            {switchingMode
              ? "Switching..."
              : activeMode === "customer"
                ? hasProviderRole
                  ? "Switch to Provider Mode"
                  : "Become a Service Provider"
                : "Switch to Customer Mode"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.button} onPress={() => void signOut()}>
          <Text style={styles.buttonText}>Sign out</Text>
        </TouchableOpacity>
      </ScrollView>
      <CustomerBottomNav active="profile" />
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { flex: 1 },
  contentContainer: { padding: 22, paddingTop: 60, paddingBottom: 28 },
  brandLogo: { marginBottom: 26 },
  title: { color: colors.textDark, fontSize: 26, fontWeight: "700", marginBottom: 18 },
  card: {
    padding: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  name: { color: colors.textDark, fontSize: 18, fontWeight: "700" },
  detail: { color: colors.textMuted, fontSize: 14, marginTop: 7 },
  locationLabel: { color: colors.textMuted, fontSize: 12, marginTop: 18 },
  appearanceSection: { marginTop: 6 },
  themeOptions: { flexDirection: "row", gap: 8, marginTop: 8 },
  themeOption: {
    flex: 1,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  themeOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  themeOptionText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "600",
  },
  themeOptionTextSelected: { color: colors.primaryDark },
  appearanceHint: { color: colors.textMuted, fontSize: 12, marginTop: 7 },
  button: {
    height: 50,
    marginTop: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  modeButton: {
    height: 50,
    marginTop: 18,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  modeButtonText: { color: colors.white, fontSize: 15, fontWeight: "700" },
  buttonText: { color: colors.error, fontSize: 15, fontWeight: "700" },
});
