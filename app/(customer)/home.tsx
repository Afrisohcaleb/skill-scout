import { useAppTheme } from "../../src/theme/AppTheme";
import type { AppColors } from "../../src/theme/AppTheme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import type { User } from "@supabase/supabase-js";
import { CustomerBottomNav } from "../../src/components/customer/CustomerBottomNav";
import {
  getActiveAccountMode,
  getCurrentAccountRoles,
  hasProviderAdminAccess,
} from "../../src/services/accountRoles";
import { ProviderCard } from "../../src/components/customer/ProviderCard";
import { ServiceCategoryCard } from "../../src/components/customer/ServiceCategoryCard";
import { getServiceCategoryPresentation } from "../../src/constants/serviceCategories";
import type { ServiceCategory } from "../../src/services/customerDiscovery";
import {
  filterProviders,
  getActiveServiceCategories,
  getApprovedProviders,
} from "../../src/services/customerDiscovery";
import type { ApprovedProvider } from "../../src/services/customerDiscovery";
import { supabase } from "../../src/services/supabase";
import { BrandName } from "../../src/components/BrandName";

const LOCATION_KEY = "skill-scout:customer-location";

interface CustomerLocation {
  country: string;
  region: string;
  city: string;
  neighborhood: string;
}

const DEFAULT_LOCATION: CustomerLocation = {
  country: "Cameroon",
  region: "",
  city: "",
  neighborhood: "",
};

function getCustomerName(user: User): string {
  const name = user.user_metadata?.full_name ?? user.user_metadata?.name;
  return typeof name === "string" && name.trim()
    ? name.trim().split(/\s+/)[0]
    : "there";
}

function locationLabel(location: CustomerLocation): string {
  const selected = [location.neighborhood, location.city, location.region]
    .map((part) => part.trim())
    .filter(Boolean);
  return selected.length > 0
    ? `${selected.join(", ")}, ${location.country}`
    : location.country;
}

export default function CustomerHomeScreen() {
  const { colors, isDark } = useAppTheme();
  const styles = createStyles(colors);
  const [user, setUser] = useState<User | null>(null);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [providers, setProviders] = useState<ApprovedProvider[]>([]);
  const [location, setLocation] =
    useState<CustomerLocation>(DEFAULT_LOCATION);
  const [locationDraft, setLocationDraft] =
    useState<CustomerLocation>(DEFAULT_LOCATION);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const loadData = useCallback(async (refresh = false) => {
    setErrorMessage("");
    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();
      if (sessionError) {
        throw sessionError;
      }
      const currentUser = sessionData.session?.user;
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
      if ((await getActiveAccountMode(currentUser.id, roles)) === "provider") {
        router.replace("/(provider)/dashboard");
        return;
      }
      setUser(currentUser);

      const savedLocation = await AsyncStorage.getItem(LOCATION_KEY);
      let parsedLocation = DEFAULT_LOCATION;
      if (savedLocation) {
        try {
          const value: unknown = JSON.parse(savedLocation);
          if (typeof value === "object" && value !== null) {
            const candidate = value as Partial<CustomerLocation>;
            parsedLocation = {
              country:
                typeof candidate.country === "string"
                  ? candidate.country
                  : DEFAULT_LOCATION.country,
              region:
                typeof candidate.region === "string" ? candidate.region : "",
              city: typeof candidate.city === "string" ? candidate.city : "",
              neighborhood:
                typeof candidate.neighborhood === "string"
                  ? candidate.neighborhood
                  : "",
            };
          }
        } catch {
          await AsyncStorage.removeItem(LOCATION_KEY);
        }
      }

      const [serviceCategories, approvedProviders] = await Promise.all([
        getActiveServiceCategories(),
        getApprovedProviders(refresh),
      ]);
      setLocation(parsedLocation);
      setLocationDraft(parsedLocation);
      setCategories(serviceCategories);
      setProviders(approvedProviders);
    } catch {
      setErrorMessage(
        "We couldn't load services right now. Check your connection and try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const matchingProviders = useMemo(
    () => filterProviders(providers, search),
    [providers, search]
  );

  const navigateToExplore = (category?: ServiceCategory) => {
    router.push({
      pathname: "/(customer)/explore",
      params: category ? { category: category.name } : {},
    });
  };

  const saveLocation = async () => {
    const nextLocation = {
      country: locationDraft.country.trim() || "Cameroon",
      region: locationDraft.region.trim(),
      city: locationDraft.city.trim(),
      neighborhood: locationDraft.neighborhood.trim(),
    };
    try {
      await AsyncStorage.setItem(LOCATION_KEY, JSON.stringify(nextLocation));
      setLocation(nextLocation);
      setLocationModalVisible(false);
    } catch {
      Alert.alert("Location not saved", "Please try again.");
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading Skill Scout...</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.loadingScreen}>
        <Text style={styles.errorText}>
          {errorMessage || "Please sign in with a customer account."}
        </Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={() => router.replace("/(auth)/login")}
        >
          <Text style={styles.retryText}>Go to login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const greetingName = getCustomerName(user);

  return (
    <View style={styles.screen}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadData(true);
            }}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.headerTop}>
          <View>
            <BrandName />
            <Text style={styles.greeting}>Hello, {greetingName} 👋</Text>
          </View>
          <TouchableOpacity
            style={styles.notificationButton}
            onPress={() => router.push("/(customer)/notifications")}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
          >
            <Text style={styles.notificationIcon}>🔔</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.locationButton}
          onPress={() => {
            setLocationDraft(location);
            setLocationModalVisible(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Selected service location: ${locationLabel(location)}. Change location.`}
        >
          <Text style={styles.locationPin}>⌖</Text>
          <View style={styles.locationCopy}>
            <Text style={styles.locationCaption}>Service location</Text>
            <Text numberOfLines={1} style={styles.locationName}>
              {locationLabel(location)}
            </Text>
          </View>
          <Text style={styles.changeLocation}>Change</Text>
        </TouchableOpacity>

        <View style={styles.searchContainer}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            style={styles.searchInput}
            placeholder="Search professionals or services"
            placeholderTextColor={colors.textLight}
            returnKeyType="search"
            accessibilityLabel="Search professionals or services"
            onSubmitEditing={() =>
              router.push({
                pathname: "/(customer)/explore",
                params: search.trim() ? { search: search.trim() } : {},
              })
            }
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch("")}>
              <Text style={styles.clearSearch}>×</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {errorMessage ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
            <TouchableOpacity onPress={() => void loadData(true)}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Service categories</Text>
          <TouchableOpacity onPress={() => navigateToExplore()}>
            <Text style={styles.seeAll}>See all</Text>
          </TouchableOpacity>
        </View>
        {categories.length > 0 ? (
          <View style={styles.categoryGrid}>
            {categories.map((category) => (
              <ServiceCategoryCard
                key={category.id}
                category={category}
                onPress={navigateToExplore}
              />
            ))}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No services available yet</Text>
            <Text style={styles.emptyDescription}>
              Service categories will appear here when they are available.
            </Text>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Approved professionals</Text>
          <TouchableOpacity onPress={() => navigateToExplore()}>
            <Text style={styles.seeAll}>Explore</Text>
          </TouchableOpacity>
        </View>
        {providers.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No approved professionals yet</Text>
            <Text style={styles.emptyDescription}>
              Approved professionals will appear here when they are ready to be
              discovered.
            </Text>
          </View>
        ) : matchingProviders.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No matching professionals</Text>
            <Text style={styles.emptyDescription}>
              Try a different name, profession, service or location.
            </Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.providerList}
          >
            {matchingProviders.slice(0, 8).map((provider) => (
              <ProviderCard
                key={provider.id}
                provider={provider}
                horizontal
                onPress={() =>
                  router.push({
                    pathname: "/(customer)/provider/[id]",
                    params: { id: provider.id },
                  })
                }
              />
            ))}
          </ScrollView>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Explore services</Text>
          <Text style={styles.curatedTag}>Browse categories</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.popularList}
        >
          {categories.slice(0, 6).map((category) => (
            <TouchableOpacity
              key={category.id}
              style={styles.popularCard}
              onPress={() => navigateToExplore(category)}
            >
              <Text style={styles.popularIcon}>
                {getServiceCategoryPresentation(category.name).icon}
              </Text>
              <Text style={styles.popularName} numberOfLines={1}>
                {getServiceCategoryPresentation(category.name).label}
              </Text>
              <Text style={styles.popularAction}>Browse services</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </ScrollView>

      <CustomerBottomNav active="home" />

      <Modal
        visible={locationModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setLocationModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Service location</Text>
              <TouchableOpacity onPress={() => setLocationModalVisible(false)}>
                <Text style={styles.modalClose}>×</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.modalHint}>
              Choose where you need a service. This does not use your device
              location.
            </Text>
            {(
              [
                ["country", "Country"],
                ["region", "Region"],
                ["city", "City"],
                ["neighborhood", "Neighborhood"],
              ] as const
            ).map(([key, label]) => (
              <View key={key} style={styles.locationField}>
                <Text style={styles.inputLabel}>{label}</Text>
                <TextInput
                  style={styles.locationInput}
                  value={locationDraft[key]}
                  onChangeText={(text) =>
                    setLocationDraft((current) => ({
                      ...current,
                      [key]: text,
                    }))
                  }
                  placeholder={key === "country" ? "Cameroon" : label}
                  autoCapitalize="words"
                />
              </View>
            ))}
            <TouchableOpacity
              style={styles.saveLocationButton}
              onPress={() => void saveLocation()}
            >
              <Text style={styles.saveLocationText}>Save location</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28 },
  loadingScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 24,
    backgroundColor: colors.background,
  },
  loadingText: { color: colors.textMuted, fontSize: 14 },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 17,
  },
  greeting: { marginTop: 5, color: colors.textDark, fontSize: 23, fontWeight: "700" },
  notificationButton: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  notificationIcon: { color: colors.textDark, fontSize: 22 },
  locationButton: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 13,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  locationPin: { color: colors.primary, fontSize: 24, marginRight: 10 },
  locationCopy: { flex: 1 },
  locationCaption: { color: colors.textMuted, fontSize: 11 },
  locationName: { color: colors.textDark, fontSize: 14, fontWeight: "600", marginTop: 2 },
  changeLocation: { color: colors.primary, fontSize: 12, fontWeight: "700" },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    height: 52,
    marginTop: 16,
    paddingHorizontal: 14,
    borderRadius: 13,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchIcon: { color: colors.textMuted, fontSize: 23, marginRight: 10 },
  searchInput: { flex: 1, color: colors.textDark, fontSize: 14, paddingVertical: 8 },
  clearSearch: { color: colors.textMuted, fontSize: 24, paddingLeft: 8 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 25,
    marginBottom: 13,
  },
  sectionTitle: { color: colors.textDark, fontSize: 17, fontWeight: "700" },
  seeAll: { color: colors.primary, fontSize: 13, fontWeight: "600" },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  emptyCard: {
    padding: 18,
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyTitle: { color: colors.textDark, fontSize: 15, fontWeight: "700" },
  emptyDescription: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5,
  },
  providerList: { paddingBottom: 2 },
  curatedTag: { color: colors.textMuted, fontSize: 11 },
  popularList: { paddingBottom: 3 },
  popularCard: {
    width: 150,
    minHeight: 126,
    padding: 13,
    marginRight: 10,
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  popularIcon: { fontSize: 24, marginBottom: 8 },
  popularName: { color: colors.textDark, fontSize: 13, fontWeight: "700" },
  popularAction: { color: colors.primary, fontSize: 11, marginTop: 8 },
  errorBanner: {
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.errorBackground,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  errorText: { color: colors.error, fontSize: 14, textAlign: "center" },
  retryButton: {
    marginTop: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
  retryText: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(17, 24, 39, 0.4)",
  },
  modalCard: {
    padding: 22,
    paddingBottom: 34,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.white,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalTitle: { color: colors.textDark, fontSize: 20, fontWeight: "700" },
  modalClose: { color: colors.textMuted, fontSize: 28 },
  modalHint: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginVertical: 9 },
  locationField: { marginTop: 11 },
  inputLabel: { color: colors.textMedium, fontSize: 13, fontWeight: "600", marginBottom: 6 },
  locationInput: {
    height: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    color: colors.textDark,
    fontSize: 14,
  },
  saveLocationButton: {
    height: 50,
    marginTop: 19,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  saveLocationText: { color: colors.white, fontSize: 15, fontWeight: "700" },
});
