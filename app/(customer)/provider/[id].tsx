import { useAppTheme } from "../../../src/theme/AppTheme";
import type { AppColors } from "../../../src/theme/AppTheme";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { CustomerBottomNav } from "../../../src/components/customer/CustomerBottomNav";
import {
  getActiveAccountMode,
  getCurrentAccountRoles,
  hasProviderAdminAccess,
} from "../../../src/services/accountRoles";
import type { ApprovedProviderProfile } from "../../../src/services/customerDiscovery";
import { getApprovedProviderProfile } from "../../../src/services/customerDiscovery";
import { supabase } from "../../../src/services/supabase";

export default function CustomerProviderProfileScreen() {
  const { colors, isDark } = useAppTheme();
  const styles = createStyles(colors);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [provider, setProvider] = useState<ApprovedProviderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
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
        if (!roles.includes("customer")) {
          router.replace("/(auth)/login");
          return;
        }
        if ((await getActiveAccountMode(user.id, roles)) === "provider") {
          router.replace("/(provider)/dashboard");
          return;
        }
        if (typeof id !== "string" || !id) {
          setErrorMessage("This provider profile could not be found.");
          return;
        }
        const profile = await getApprovedProviderProfile(id);
        if (active) {
          setProvider(profile);
          if (!profile) {
            setErrorMessage("This approved provider profile is no longer available.");
          }
        }
      } catch {
        if (active) {
          setErrorMessage(
            "We couldn't load this professional's profile. Check your connection and try again."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <View style={styles.stateScreen}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.stateText}>Loading professional profile...</Text>
      </View>
    );
  }

  if (!provider) {
    return (
      <View style={styles.screen}>
        <View style={styles.errorContent}>
          <Text style={styles.errorTitle}>Profile unavailable</Text>
          <Text style={styles.stateText}>{errorMessage}</Text>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.replace("/(customer)/explore")}
          >
            <Text style={styles.backButtonText}>Back to Explore</Text>
          </TouchableOpacity>
        </View>
        <CustomerBottomNav active="explore" />
      </View>
    );
  }

  const professions = [
    provider.primary_profession,
    ...provider.categories,
  ].filter((value): value is string => Boolean(value));
  const locations = provider.service_area_details.length
    ? provider.service_area_details.map((area) =>
        [area.area_label, area.city, area.region, area.country]
          .filter(Boolean)
          .join(", ")
      )
    : [[provider.city, provider.region, provider.country].filter(Boolean).join(", ")];
  const price =
    provider.starting_price === null
      ? "Price agreed with the provider"
      : `${provider.currency} ${provider.starting_price}${
          provider.pricing_type === "hourly"
            ? " / hour"
            : provider.pricing_type === "fixed"
              ? " starting price"
              : ""
        }`;

  return (
    <View style={styles.screen}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          style={styles.backLink}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Text style={styles.backLinkText}>‹  Explore</Text>
        </TouchableOpacity>

        <View style={styles.hero}>
          {provider.photo_url ? (
            <Image
              source={{ uri: provider.photo_url }}
              style={styles.avatar}
              accessibilityLabel={`${provider.full_name}'s profile photo`}
            />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarInitial}>
                {provider.full_name.trim().charAt(0).toUpperCase() || "S"}
              </Text>
            </View>
          )}
          <Text style={styles.name}>{provider.full_name}</Text>
          <Text style={styles.title}>
            {provider.professional_title ||
              provider.primary_profession ||
              "Service professional"}
          </Text>
          <View style={styles.approvedBadge}>
            <Text style={styles.approvedText}>✓ Verified professional</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>About</Text>
          <Text style={styles.bodyText}>
            {provider.biography?.trim() || "No biography provided."}
          </Text>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Experience</Text>
            <Text style={styles.detailValue}>
              {provider.years_experience === null
                ? "Not specified"
                : `${provider.years_experience} ${
                    provider.years_experience === 1 ? "year" : "years"
                  }`}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Starting price</Text>
            <Text style={styles.detailValue}>{price}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Services offered</Text>
          {professions.length ? (
            <View style={styles.chipContainer}>
              {professions.map((profession) => (
                <View key={profession} style={styles.chip}>
                  <Text style={styles.chipText}>{profession}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.bodyText}>No services listed.</Text>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Service locations</Text>
          {locations.filter(Boolean).length ? (
            locations.map((location, index) => (
              <Text key={`${location}-${index}`} style={styles.bodyText}>
                {location}
              </Text>
            ))
          ) : (
            <Text style={styles.bodyText}>No service areas listed.</Text>
          )}
          {provider.service_radius_km ? (
            <Text style={styles.mutedText}>
              Also serves within {provider.service_radius_km} km.
            </Text>
          ) : null}
        </View>

        {provider.qualifications?.trim() ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Qualifications</Text>
            <Text style={styles.bodyText}>{provider.qualifications}</Text>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Portfolio</Text>
          {provider.portfolio.length ? (
            <View style={styles.portfolioGrid}>
              {provider.portfolio.map((item) => (
                <View key={item.id} style={styles.portfolioItem}>
                  {item.photo_url ? (
                    <Image
                      source={{ uri: item.photo_url }}
                      style={styles.portfolioImage}
                      accessibilityLabel={
                        item.description || "Provider portfolio image"
                      }
                    />
                  ) : (
                    <View style={styles.portfolioPlaceholder}>
                      <Text style={styles.mutedText}>Image unavailable</Text>
                    </View>
                  )}
                  {item.description ? (
                    <Text style={styles.portfolioDescription}>
                      {item.description}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.bodyText}>No portfolio images provided.</Text>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Customer reviews</Text>
          <Text style={styles.bodyText}>
            Reviews will appear here when verified customer reviews are available.
          </Text>
        </View>
      </ScrollView>

      <View style={styles.bookingBar}>
        <TouchableOpacity
          style={styles.bookButton}
          onPress={() =>
            router.push({
              pathname: "/(customer)/booking/[providerId]",
              params: { providerId: provider.id },
            })
          }
          accessibilityRole="button"
          accessibilityLabel={`Start booking with ${provider.full_name}`}
        >
          <Text style={styles.bookButtonText}>Book This Professional</Text>
        </TouchableOpacity>
      </View>
      <CustomerBottomNav active="explore" />
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24 },
  stateScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.background,
  },
  stateText: { color: colors.textMuted, fontSize: 14, lineHeight: 21, textAlign: "center" },
  errorContent: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  errorTitle: { color: colors.textDark, fontSize: 20, fontWeight: "700", marginBottom: 8 },
  backButton: { marginTop: 18, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.primary },
  backButtonText: { color: colors.white, fontWeight: "700" },
  backLink: { alignSelf: "flex-start", paddingVertical: 5, marginBottom: 12 },
  backLinkText: { color: colors.primaryDark, fontSize: 15, fontWeight: "700" },
  hero: { alignItems: "center", paddingVertical: 20 },
  avatar: { width: 108, height: 108, borderRadius: 54, backgroundColor: colors.primaryLight },
  avatarPlaceholder: { width: 108, height: 108, borderRadius: 54, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  avatarInitial: { color: colors.primaryDark, fontSize: 40, fontWeight: "700" },
  name: { color: colors.textDark, fontSize: 23, fontWeight: "700", textAlign: "center", marginTop: 13 },
  title: { color: colors.textMuted, fontSize: 15, textAlign: "center", marginTop: 5 },
  approvedBadge: { marginTop: 10, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 18, backgroundColor: colors.primaryLight },
  approvedText: { color: colors.primaryStrong, fontSize: 12, fontWeight: "700" },
  section: { padding: 16, marginBottom: 12, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { color: colors.textDark, fontSize: 16, fontWeight: "700", marginBottom: 10 },
  bodyText: { color: colors.textBody, fontSize: 14, lineHeight: 21, marginBottom: 5 },
  mutedText: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  detailRow: { flexDirection: "row", justifyContent: "space-between", paddingTop: 11, marginTop: 8, borderTopWidth: 1, borderTopColor: colors.surfaceMuted },
  detailLabel: { color: colors.textMuted, fontSize: 13 },
  detailValue: { maxWidth: "60%", color: colors.textDark, fontSize: 13, fontWeight: "600", textAlign: "right" },
  chipContainer: { flexDirection: "row", flexWrap: "wrap" },
  chip: { paddingHorizontal: 10, paddingVertical: 7, marginRight: 7, marginBottom: 7, borderRadius: 18, backgroundColor: colors.primaryTint },
  chipText: { color: colors.primaryStrong, fontSize: 12, fontWeight: "600" },
  portfolioGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  portfolioItem: { width: "48%", marginBottom: 11 },
  portfolioImage: { width: "100%", aspectRatio: 1, borderRadius: 10, backgroundColor: colors.surfaceMuted },
  portfolioPlaceholder: { width: "100%", aspectRatio: 1, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: colors.surfaceMuted },
  portfolioDescription: { color: colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 5 },
  bookingBar: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.border },
  bookButton: { height: 50, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.primary },
  bookButtonText: { color: colors.white, fontSize: 15, fontWeight: "700" },
});
