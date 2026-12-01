import { useAppTheme } from "../../src/theme/AppTheme";
import type { AppColors } from "../../src/theme/AppTheme";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import {
  getActiveAccountMode,
  getCurrentAccountRoles,
  hasProviderAdminAccess,
} from "../../src/services/accountRoles";
import { supabase } from "../../src/services/supabase";

export default function ProviderDashboard() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [message, setMessage] = useState("Checking provider access...");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const routeProvider = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) {
          throw error;
        }
        const user = data.session?.user;
        if (!user) {
          router.replace("/(auth)/login");
          return;
        }
        if (await hasProviderAdminAccess()) {
          router.replace("/(admin)");
          return;
        }
        const roles = await getCurrentAccountRoles();
        if (!roles.includes("provider")) {
          setMessage(
            "This account does not have provider access. Switch modes from your customer profile to start provider onboarding."
          );
          return;
        }
        if ((await getActiveAccountMode(user.id, roles)) !== "provider") {
          router.replace("/(customer)/home");
          return;
        }

        router.replace("/(provider-onboarding)/submitted");
      } catch {
        setMessage("Provider access could not be checked. Please try again.");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    void routeProvider();
    return () => {
      active = false;
    };
  }, []);

  return (
    <View style={styles.container}>
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      <Text style={styles.message}>{message}</Text>
      {!loading ? (
        <TouchableOpacity
          style={styles.button}
          onPress={() => router.replace("/(auth)/login")}
        >
          <Text style={styles.buttonText}>Back to login</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    padding: 28,
    justifyContent: "center",
    alignItems: "center",
    gap: 18,
    backgroundColor: colors.background,
  },
  message: { color: colors.textDark, fontSize: 16, lineHeight: 24, textAlign: "center" },
  button: {
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  buttonText: { color: colors.white, fontWeight: "700" },
});
