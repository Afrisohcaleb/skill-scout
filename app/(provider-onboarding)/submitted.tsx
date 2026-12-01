import { useAppTheme } from "../../src/theme/AppTheme";
import type { AppColors } from "../../src/theme/AppTheme";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { BrandName } from "../../src/components/BrandName";
import { initializeProviderApplication, providerErrorMessage } from "../../src/services/providerOnboarding";
import type { ProviderApplication } from "../../src/services/providerOnboarding";
import {
  getActiveAccountMode,
  getCurrentAccountRoles,
  hasProviderAdminAccess,
  setActiveAccountMode,
} from "../../src/services/accountRoles";
import { supabase } from "../../src/services/supabase";

const STATUS_COPY: Record<ProviderApplication["verification_status"], string> = {
  incomplete: "Your application is not complete yet.",
  pending: "Your application is waiting for administrator review.",
  approved: "Your provider profile is approved.",
  rejected: "Your application needs changes before it can be approved.",
};

export default function ProviderApplicationStatusScreen() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [profile, setProfile] = useState<ProviderApplication | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) {
          throw error;
        }
        if (!data.session?.user) {
          router.replace("/(auth)/login");
          return;
        }
        if (await hasProviderAdminAccess()) {
          router.replace("/(admin)");
          return;
        }
        const roles = await getCurrentAccountRoles();
        if (!roles.includes("provider")) {
          setErrorMessage("Provider access is not enabled for this account.");
          return;
        }
        if (
          (await getActiveAccountMode(data.session.user.id, roles)) !==
          "provider"
        ) {
          router.replace("/(customer)/home");
          return;
        }
        const result = await initializeProviderApplication(data.session.user);
        if (active) {
          setProfile(result.profile);
        }
      } catch (error) {
        if (active) {
          setErrorMessage(providerErrorMessage(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setErrorMessage("Could not sign out. Please try again.");
      return;
    }
    router.replace("/(auth)/login");
  };

  const switchToCustomerMode = async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.user) {
      setErrorMessage("Could not switch modes. Please sign in again.");
      return;
    }
    try {
      await setActiveAccountMode(data.session.user.id, "customer");
      router.replace("/(customer)/home");
    } catch {
      setErrorMessage("Could not switch to Customer Mode. Please try again.");
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Provider profile</Text>
        <Text style={styles.body}>{errorMessage || "No profile was found."}</Text>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => router.replace("/(provider-onboarding)")}
        >
          <Text style={styles.secondaryButtonText}>Open onboarding</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const statusColor =
    profile.verification_status === "rejected"
      ? colors.error
      : profile.verification_status === "approved"
        ? colors.primary
        : colors.textDark;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <BrandName size="large" style={styles.brandLogo} />
      <Text style={styles.title}>Provider profile</Text>
      <View style={styles.card}>
        <Text style={styles.statusLabel}>Verification status</Text>
        <Text style={[styles.status, { color: statusColor }]}>
          {profile.verification_status.toUpperCase()}
        </Text>
        <Text style={styles.body}>
          {STATUS_COPY[profile.verification_status]}
        </Text>
        {profile.verification_status === "rejected" ? (
          <View style={styles.feedback}>
            <Text style={styles.feedbackTitle}>Administrator feedback</Text>
            <Text style={styles.body}>
              {profile.rejection_reason ||
                "No feedback was included. Contact support for details."}
            </Text>
          </View>
        ) : null}
        {profile.verification_status === "approved" ? (
          <Text style={styles.body}>
            Changes to professional or verification details require another
            administrator review before the profile is publicly listed.
          </Text>
        ) : null}
        <View style={styles.profileDetails}>
          <Text style={styles.detailsTitle}>Submitted profile</Text>
          {[
            ["Name", profile.full_name],
            ["Email", profile.email],
            ["Phone", profile.phone_number],
            ["Professional title", profile.professional_title],
            ["Profession", profile.primary_profession],
            [
              "Experience",
              profile.years_experience === null
                ? null
                : `${profile.years_experience} years`,
            ],
            ["Biography", profile.biography],
            [
              "Service location",
              [profile.city, profile.region, profile.country]
                .filter(Boolean)
                .join(", "),
            ],
            [
              "Indicative price",
              profile.pricing_type === "negotiable"
                ? "Negotiable"
                : profile.starting_price === null
                  ? profile.pricing_type
                  : `${profile.currency} ${profile.starting_price} (${profile.pricing_type})`,
            ],
          ].map(([label, value]) => (
            <View key={label} style={styles.detailRow}>
              <Text style={styles.detailLabel}>{label}</Text>
              <Text style={styles.detailValue}>{value || "Not provided"}</Text>
            </View>
          ))}
        </View>
        {profile.submitted_at ? (
          <Text style={styles.date}>
            Submitted {new Date(profile.submitted_at).toLocaleDateString()}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.push("/(provider)/bookings")}
        >
          <Text style={styles.primaryButtonText}>Manage booking requests</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.push("/(provider-onboarding)")}
        >
          <Text style={styles.primaryButtonText}>
            {profile.verification_status === "rejected"
              ? "Edit and resubmit"
              : profile.verification_status === "approved"
                ? "Manage profile"
                : profile.verification_status === "pending"
                  ? "Edit application"
                  : "Complete profile"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => void switchToCustomerMode()}
        >
          <Text style={styles.secondaryButtonText}>Switch to Customer Mode</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => void handleSignOut()}
        >
          <Text style={styles.secondaryButtonText}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  center: {
    flex: 1,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  container: {
    flexGrow: 1,
    padding: 24,
    paddingTop: 60,
    backgroundColor: colors.background,
  },
  brandLogo: { marginBottom: 28 },
  title: { color: colors.textDark, fontSize: 27, fontWeight: "700", marginBottom: 20 },
  card: {
    padding: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    gap: 10,
  },
  statusLabel: { color: colors.textMuted, fontSize: 13 },
  status: { fontSize: 20, fontWeight: "800", letterSpacing: 0.4 },
  body: { color: colors.textDark, fontSize: 15, lineHeight: 22 },
  profileDetails: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  detailsTitle: {
    color: colors.textDark,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 5,
  },
  detailRow: { paddingVertical: 8 },
  detailLabel: { color: colors.textMuted, fontSize: 12, marginBottom: 3 },
  detailValue: { color: colors.textDark, fontSize: 14, lineHeight: 20 },
  feedback: {
    padding: 14,
    marginTop: 8,
    borderRadius: 10,
    backgroundColor: colors.errorBackground,
    gap: 6,
  },
  feedbackTitle: { color: colors.error, fontSize: 14, fontWeight: "700" },
  date: { color: colors.textMuted, fontSize: 13, marginTop: 6 },
  actions: { gap: 12, marginTop: 24 },
  primaryButton: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: { color: colors.white, fontSize: 15, fontWeight: "700" },
  secondaryButton: {
    minHeight: 50,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  secondaryButtonText: { color: colors.textDark, fontSize: 15, fontWeight: "600" },
});
