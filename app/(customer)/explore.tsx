import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { CustomerBottomNav } from "../../src/components/customer/CustomerBottomNav";
import { ProviderCard } from "../../src/components/customer/ProviderCard";
import { ServiceCategoryCard } from "../../src/components/customer/ServiceCategoryCard";
import {
  getActiveAccountMode,
  getCurrentAccountRoles,
  hasProviderAdminAccess,
} from "../../src/services/accountRoles";
import type { ServiceCategory } from "../../src/services/customerDiscovery";
import {
  filterProviders,
  getActiveServiceCategories,
  getApprovedProviders,
} from "../../src/services/customerDiscovery";
import type { ApprovedProvider } from "../../src/services/customerDiscovery";
import { supabase } from "../../src/services/supabase";

interface ProviderFilters {
  category: string | null;
  location: string;
  minimumExperience: string;
  minimumPrice: string;
  maximumPrice: string;
}

const EMPTY_FILTERS: ProviderFilters = {
  category: null,
  location: "",
  minimumExperience: "",
  minimumPrice: "",
  maximumPrice: "",
};

function providerMatchesFilters(
  provider: ApprovedProvider,
  filters: ProviderFilters
): boolean {
  const locationQuery = filters.location.trim().toLocaleLowerCase();
  const locationText = [
    provider.city,
    provider.region,
    provider.country,
    ...provider.service_areas,
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase();
  const minimumExperience = Number(filters.minimumExperience);
  const minimumPrice = Number(filters.minimumPrice);
  const maximumPrice = Number(filters.maximumPrice);

  if (
    locationQuery &&
    !locationText.includes(locationQuery)
  ) {
    return false;
  }
  if (
    filters.minimumExperience &&
    (provider.years_experience === null ||
      provider.years_experience < minimumExperience)
  ) {
    return false;
  }
  if (
    filters.minimumPrice &&
    (provider.starting_price === null ||
      provider.starting_price < minimumPrice)
  ) {
    return false;
  }
  if (
    filters.maximumPrice &&
    (provider.starting_price === null ||
      provider.starting_price > maximumPrice)
  ) {
    return false;
  }
  return true;
}

export default function CustomerExploreScreen() {
  const params = useLocalSearchParams<{ category?: string; search?: string }>();
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [providers, setProviders] = useState<ApprovedProvider[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<ProviderFilters>(EMPTY_FILTERS);
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const category =
      typeof params.category === "string" ? params.category : null;
    setSelectedCategory(category);
    setFilters((current) => ({ ...current, category }));
    setSearch(typeof params.search === "string" ? params.search : "");
  }, [params.category, params.search]);

  const loadData = useCallback(async (refresh = false) => {
    setErrorMessage("");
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

      const [serviceCategories, approvedProviders] = await Promise.all([
        getActiveServiceCategories(),
        getApprovedProviders(refresh),
      ]);
      setCategories(serviceCategories);
      setProviders(approvedProviders);
    } catch {
      setErrorMessage(
        "We couldn't load service listings. Check your connection and try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const matchingProviders = useMemo(() => {
    const category = filters.category ?? selectedCategory;
    return filterProviders(providers, search, category).filter((provider) =>
      providerMatchesFilters(provider, filters)
    );
  }, [filters, providers, search, selectedCategory]);

  const suggestions = useMemo(
    () => (search.trim() ? filterProviders(providers, search).slice(0, 4) : []),
    [providers, search]
  );

  const toggleCategory = (category: ServiceCategory) => {
    setSelectedCategory((current) => {
      const next = current === category.name ? null : category.name;
      setFilters((currentFilters) => ({ ...currentFilters, category: next }));
      return next;
    });
  };

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setSelectedCategory(null);
  };

  const activeFilterCount = [
    filters.category,
    filters.location.trim(),
    filters.minimumExperience.trim(),
    filters.minimumPrice.trim(),
    filters.maximumPrice.trim(),
  ].filter(Boolean).length;

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      <View style={styles.header}>
        <Text style={styles.brand}>Skill Scout</Text>
        <Text style={styles.title}>Explore services</Text>
        <Text style={styles.subtitle}>
          Find an approved professional for the work you need done.
        </Text>
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchContainer}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search name, profession, service or city"
            placeholderTextColor="#9CA3AF"
            returnKeyType="search"
            accessibilityLabel="Search providers and services"
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch("")}>
              <Text style={styles.clearButton}>×</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <TouchableOpacity
          style={styles.filterButton}
          onPress={() => setFiltersVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Open provider filters"
        >
          <Text style={styles.filterButtonText}>Filters{activeFilterCount ? ` (${activeFilterCount})` : ""}</Text>
        </TouchableOpacity>
      </View>

      {suggestions.length > 0 ? (
        <View style={styles.suggestions}>
          {suggestions.map((provider) => (
            <TouchableOpacity
              key={provider.id}
              style={styles.suggestion}
              onPress={() =>
                router.push({
                  pathname: "/(customer)/provider/[id]",
                  params: { id: provider.id },
                })
              }
            >
              <Text style={styles.suggestionName}>{provider.full_name}</Text>
              <Text style={styles.suggestionDetail} numberOfLines={1}>
                {provider.professional_title ||
                  provider.primary_profession ||
                  provider.categories.join(", ")}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      <Text style={styles.categoryHeading}>Service categories</Text>
      {loading && categories.length === 0 ? (
        <View style={styles.categoryLoading}>
          <ActivityIndicator color="#16A34A" />
        </View>
      ) : categories.length > 0 ? (
        <FlatList
          horizontal
          data={categories}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={styles.categoryItem}>
              <ServiceCategoryCard
                category={item}
                onPress={toggleCategory}
                compact
                selected={filters.category === item.name}
              />
            </View>
          )}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryList}
        />
      ) : null}

      {filters.category ? (
        <View style={styles.filterRow}>
          <Text style={styles.filterLabel}>Showing: {filters.category}</Text>
          <TouchableOpacity
            onPress={() => {
              setSelectedCategory(null);
              setFilters((current) => ({ ...current, category: null }));
            }}
          >
            <Text style={styles.clearFilter}>Clear</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {errorMessage ? (
        <View style={styles.stateContainer}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity onPress={() => void loadData(true)}>
            <Text style={styles.retry}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : loading ? (
        <View style={styles.stateContainer}>
          <ActivityIndicator color="#16A34A" size="large" />
          <Text style={styles.stateText}>Loading approved professionals...</Text>
        </View>
      ) : providers.length === 0 ? (
        <View style={styles.stateContainer}>
          <Text style={styles.emptyIcon}>🧰</Text>
          <Text style={styles.emptyTitle}>No approved providers yet</Text>
          <Text style={styles.stateText}>
            Approved service professionals will show up here when available.
          </Text>
        </View>
      ) : matchingProviders.length === 0 ? (
        <View style={styles.stateContainer}>
          <Text style={styles.emptyTitle}>No matching providers</Text>
          <Text style={styles.stateText}>
            Try another search or clear some filters.
          </Text>
          {activeFilterCount ? (
            <TouchableOpacity onPress={clearFilters}>
              <Text style={styles.retry}>Clear filters</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : (
        <FlatList
          style={styles.results}
          data={matchingProviders}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <ProviderCard
              provider={item}
              onPress={() =>
                router.push({
                  pathname: "/(customer)/provider/[id]",
                  params: { id: item.id },
                })
              }
            />
          )}
          contentContainerStyle={styles.providerList}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadData(true);
              }}
              tintColor="#16A34A"
            />
          }
          ListHeaderComponent={
            <Text style={styles.resultCount}>
              {matchingProviders.length}{" "}
              {matchingProviders.length === 1 ? "professional" : "professionals"}
            </Text>
          }
        />
      )}

      <CustomerBottomNav active="explore" />

      <Modal
        visible={filtersVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFiltersVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filter professionals</Text>
              <TouchableOpacity onPress={() => setFiltersVisible(false)}>
                <Text style={styles.modalClose}>×</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.filterLabel}>Profession</Text>
            <View style={styles.filterCategories}>
              {categories.map((category) => (
                <TouchableOpacity
                  key={category.id}
                  style={[
                    styles.categoryChip,
                    filters.category === category.name && styles.categoryChipSelected,
                  ]}
                  onPress={() =>
                    setFilters((current) => ({
                      ...current,
                      category:
                        current.category === category.name
                          ? null
                          : category.name,
                    }))
                  }
                >
                  <Text
                    style={[
                      styles.categoryChipText,
                      filters.category === category.name &&
                        styles.categoryChipTextSelected,
                    ]}
                  >
                    {category.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.filterLabel}>Location or service area</Text>
            <TextInput
              style={styles.filterInput}
              value={filters.location}
              onChangeText={(text) =>
                setFilters((current) => ({ ...current, location: text }))
              }
              placeholder="City, region, or area"
              autoCapitalize="words"
            />
            <View style={styles.rangeRow}>
              <View style={styles.rangeField}>
                <Text style={styles.filterLabel}>Min. experience (years)</Text>
                <TextInput
                  style={styles.filterInput}
                  value={filters.minimumExperience}
                  onChangeText={(text) =>
                    setFilters((current) => ({
                      ...current,
                      minimumExperience: text.replace(/[^0-9]/g, ""),
                    }))
                  }
                  keyboardType="number-pad"
                  placeholder="Any"
                />
              </View>
              <View style={styles.rangeField}>
                <Text style={styles.filterLabel}>Min. price</Text>
                <TextInput
                  style={styles.filterInput}
                  value={filters.minimumPrice}
                  onChangeText={(text) =>
                    setFilters((current) => ({
                      ...current,
                      minimumPrice: text.replace(/[^0-9]/g, ""),
                    }))
                  }
                  keyboardType="number-pad"
                  placeholder="Any"
                />
              </View>
            </View>
            <Text style={styles.filterLabel}>Max. starting price</Text>
            <TextInput
              style={styles.filterInput}
              value={filters.maximumPrice}
              onChangeText={(text) =>
                setFilters((current) => ({
                  ...current,
                  maximumPrice: text.replace(/[^0-9]/g, ""),
                }))
              }
              keyboardType="number-pad"
              placeholder="Any"
            />
            <Text style={styles.ratingNote}>
              Ratings are not shown because the current database has no customer review data.
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.clearAllButton}
                onPress={clearFilters}
              >
                <Text style={styles.clearAllText}>Clear all</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.applyButton}
                onPress={() => {
                  setSelectedCategory(filters.category);
                  setFiltersVisible(false);
                }}
              >
                <Text style={styles.applyButtonText}>Show results</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F9FAFB" },
  header: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  brand: { color: "#16A34A", fontSize: 15, fontWeight: "700" },
  title: { color: "#1F2937", fontSize: 24, fontWeight: "700", marginTop: 5 },
  subtitle: { color: "#6B7280", fontSize: 14, marginTop: 5 },
  searchRow: { flexDirection: "row", marginHorizontal: 20, marginTop: 12, gap: 8 },
  searchContainer: {
    flex: 1,
    height: 50,
    paddingHorizontal: 13,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },
  searchIcon: { color: "#6B7280", fontSize: 22, marginRight: 8 },
  searchInput: { flex: 1, color: "#1F2937", fontSize: 14, paddingVertical: 8 },
  clearButton: { color: "#6B7280", fontSize: 23, paddingLeft: 8 },
  filterButton: {
    justifyContent: "center",
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: "#DCFCE7",
  },
  filterButtonText: { color: "#166534", fontWeight: "700", fontSize: 13 },
  suggestions: {
    marginHorizontal: 20,
    marginTop: 4,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    overflow: "hidden",
  },
  suggestion: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  suggestionName: { color: "#1F2937", fontSize: 14, fontWeight: "600" },
  suggestionDetail: { color: "#6B7280", fontSize: 12, marginTop: 2 },
  categoryHeading: {
    marginTop: 20,
    marginBottom: 10,
    paddingHorizontal: 20,
    color: "#1F2937",
    fontSize: 16,
    fontWeight: "700",
  },
  categoryLoading: { height: 54, alignItems: "center", justifyContent: "center" },
  categoryList: { paddingHorizontal: 20, paddingBottom: 2 },
  categoryItem: { marginRight: 8, borderRadius: 14 },
  filterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: 20,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: "#DCFCE7",
  },
  filterLabel: { color: "#374151", fontSize: 13, fontWeight: "600", marginBottom: 7 },
  clearFilter: { color: "#15803D", fontSize: 13, fontWeight: "700" },
  results: { flex: 1, marginTop: 13 },
  providerList: { paddingHorizontal: 20, paddingBottom: 20 },
  resultCount: { color: "#6B7280", fontSize: 13, fontWeight: "600", marginBottom: 11 },
  separator: { height: 10 },
  stateContainer: {
    flex: 1,
    paddingHorizontal: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyIcon: { fontSize: 34, marginBottom: 10 },
  emptyTitle: { color: "#1F2937", fontSize: 17, fontWeight: "700", textAlign: "center" },
  stateText: { color: "#6B7280", fontSize: 14, lineHeight: 21, textAlign: "center", marginTop: 7 },
  errorText: { color: "#DC2626", fontSize: 14, textAlign: "center", lineHeight: 20 },
  retry: { color: "#16A34A", fontSize: 14, fontWeight: "700", marginTop: 12 },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(17, 24, 39, 0.4)" },
  modalCard: {
    maxHeight: "90%",
    padding: 22,
    paddingBottom: 30,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: "#FFFFFF",
  },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 15 },
  modalTitle: { color: "#1F2937", fontSize: 20, fontWeight: "700" },
  modalClose: { color: "#6B7280", fontSize: 28 },
  filterCategories: { flexDirection: "row", flexWrap: "wrap", marginBottom: 15 },
  categoryChip: { paddingHorizontal: 10, paddingVertical: 7, marginRight: 7, marginBottom: 7, borderRadius: 20, backgroundColor: "#F3F4F6" },
  categoryChipSelected: { backgroundColor: "#DCFCE7" },
  categoryChipText: { color: "#4B5563", fontSize: 12 },
  categoryChipTextSelected: { color: "#166534", fontWeight: "700" },
  filterInput: {
    height: 44,
    paddingHorizontal: 12,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    color: "#1F2937",
    fontSize: 14,
  },
  rangeRow: { flexDirection: "row", gap: 12 },
  rangeField: { flex: 1 },
  ratingNote: { color: "#6B7280", fontSize: 12, lineHeight: 17, marginTop: 1 },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 20 },
  clearAllButton: { flex: 1, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: "#F3F4F6" },
  clearAllText: { color: "#374151", fontSize: 14, fontWeight: "700" },
  applyButton: { flex: 1, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: "#16A34A" },
  applyButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
});
