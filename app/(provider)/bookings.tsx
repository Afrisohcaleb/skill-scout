import { useAppTheme } from "../../src/theme/AppTheme";
import type { AppColors } from "../../src/theme/AppTheme";
import { router } from "expo-router";
import { BrandName } from "../../src/components/BrandName";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { BookingStatusBadge } from "../../src/components/BookingStatusBadge";
import {
  getCurrentAccountRoles,
  getActiveAccountMode,
  hasProviderAdminAccess,
} from "../../src/services/accountRoles";
import type { Booking } from "../../src/services/bookings";
import {
  getProviderBookings,
  getProviderProfileId,
} from "../../src/services/bookings";
import { supabase } from "../../src/services/supabase";

type ProviderFilter = "requests" | "upcoming" | "completed" | "other";

const FILTERS: Array<[ProviderFilter, string]> = [
  ["requests", "New requests"],
  ["upcoming", "Upcoming"],
  ["completed", "Completed"],
  ["other", "Rejected / cancelled"],
];

function matchesFilter(booking: Booking, filter: ProviderFilter): boolean {
  if (filter === "requests") return booking.status === "pending";
  if (filter === "upcoming") {
    return booking.status === "accepted" || booking.status === "in_progress";
  }
  if (filter === "completed") return booking.status === "completed";
  return booking.status === "rejected" || booking.status === "cancelled";
}

export default function ProviderBookingsScreen() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filter, setFilter] = useState<ProviderFilter>("requests");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const loadBookings = useCallback(async () => {
    setErrorMessage("");
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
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
        router.replace("/(customer)/home");
        return;
      }
      if ((await getActiveAccountMode(user.id, roles)) !== "provider") {
        router.replace("/(customer)/home");
        return;
      }
      const profileId = await getProviderProfileId(user.id);
      setBookings(profileId ? await getProviderBookings(profileId) : []);
    } catch {
      setErrorMessage("Booking requests could not be loaded. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const visibleBookings = useMemo(
    () => bookings.filter((booking) => matchesFilter(booking, filter)),
    [bookings, filter]
  );

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace("/(provider-onboarding)/submitted")}>
          <Text style={styles.back}>‹  Provider profile</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.notifications}
          onPress={() => router.push("/(customer)/notifications")}
        >
          <Text style={styles.notificationText}>Notifications</Text>
        </TouchableOpacity>
        <BrandName />
        <Text style={styles.title}>Booking requests</Text>
      </View>
      <FlatList
        data={visibleBookings}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() =>
              router.push({
                pathname: "/(customer)/booking/details/[id]",
                params: { id: item.id },
              })
            }
          >
            <View style={styles.cardHeader}>
              <Text style={styles.customer} numberOfLines={1}>
                {item.customer_name}
              </Text>
              <BookingStatusBadge status={item.status} />
            </View>
            <Text style={styles.service}>{item.service_required}</Text>
            <Text style={styles.detail} numberOfLines={2}>
              {item.job_description}
            </Text>
            <Text style={styles.detail}>{item.customer_location}</Text>
            <Text style={styles.detail}>
              Requested: {item.preferred_date} at {item.preferred_time.slice(0, 5)}
            </Text>
            <Text style={styles.open}>Open request →</Text>
          </TouchableOpacity>
        )}
        ListHeaderComponent={
          <View>
            <FlatList
              horizontal
              data={FILTERS}
              keyExtractor={([key]) => key}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filters}
              renderItem={({ item: [key, label] }) => (
                <TouchableOpacity
                  style={[styles.chip, filter === key && styles.chipSelected]}
                  onPress={() => setFilter(key)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      filter === key && styles.chipTextSelected,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              )}
            />
            {errorMessage ? (
              <View style={styles.state}>
                <Text style={styles.error}>{errorMessage}</Text>
                <TouchableOpacity onPress={() => void loadBookings()}>
                  <Text style={styles.retry}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : loading ? (
              <View style={styles.state}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.detail}>Loading booking requests...</Text>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !loading && !errorMessage ? (
            <View style={styles.state}>
              <Text style={styles.emptyTitle}>
                {filter === "requests"
                  ? "No new booking requests"
                  : "No bookings in this section"}
              </Text>
              <Text style={styles.detail}>
                New requests sent to your approved provider profile will appear here.
              </Text>
            </View>
          ) : undefined
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadBookings();
            }}
            tintColor={colors.primary}
          />
        }
      />
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8 },
  back: { color: colors.primaryDark, fontSize: 13, fontWeight: "700", marginBottom: 15 },
  notifications: { position: "absolute", right: 20, top: 18 },
  notificationText: { color: colors.primaryDark, fontSize: 12, fontWeight: "700" },
  title: { color: colors.textDark, fontSize: 24, fontWeight: "700", marginTop: 4 },
  list: { paddingHorizontal: 18, paddingBottom: 20, flexGrow: 1 },
  filters: { gap: 7, paddingVertical: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: colors.border },
  chipSelected: { backgroundColor: colors.primaryLight },
  chipText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  chipTextSelected: { color: colors.primaryStrong },
  card: { padding: 15, marginTop: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.white },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  customer: { flex: 1, color: colors.textDark, fontSize: 15, fontWeight: "700" },
  service: { color: colors.textMedium, fontSize: 14, fontWeight: "600", marginTop: 8 },
  detail: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  open: { color: colors.primaryDark, fontSize: 12, fontWeight: "700", marginTop: 9 },
  state: { alignItems: "center", justifyContent: "center", padding: 26 },
  emptyTitle: { color: colors.textDark, fontSize: 17, fontWeight: "700", textAlign: "center" },
  error: { color: colors.errorDark, fontSize: 13, textAlign: "center" },
  retry: { color: colors.primaryDark, fontWeight: "700", marginTop: 10 },
});
