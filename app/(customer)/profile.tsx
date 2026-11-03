import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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

const LOCATION_KEY = "skill-scout:customer-location";

export default function CustomerProfileScreen() {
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
        <ActivityIndicator color="#16A34A" />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.content}>
        <Text style={styles.brand}>Skill Scout</Text>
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
      </View>
      <CustomerBottomNav active="profile" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F9FAFB" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { flex: 1, padding: 22, paddingTop: 60 },
  brand: { color: "#16A34A", fontSize: 17, fontWeight: "700", marginBottom: 26 },
  title: { color: "#1F2937", fontSize: 26, fontWeight: "700", marginBottom: 18 },
  card: {
    padding: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },
  name: { color: "#1F2937", fontSize: 18, fontWeight: "700" },
  detail: { color: "#6B7280", fontSize: 14, marginTop: 7 },
  locationLabel: { color: "#6B7280", fontSize: 12, marginTop: 18 },
  button: {
    height: 50,
    marginTop: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  modeButton: {
    height: 50,
    marginTop: 18,
    borderRadius: 12,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
  },
  modeButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  buttonText: { color: "#DC2626", fontSize: 15, fontWeight: "700" },
});
