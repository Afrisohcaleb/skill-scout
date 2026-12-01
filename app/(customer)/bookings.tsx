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
import { CustomerBottomNav } from "../../src/components/customer/CustomerBottomNav";
import { BookingStatusBadge } from "../../src/components/BookingStatusBadge";
import {
  getCurrentAccountRoles,
  hasProviderAdminAccess,
} from "../../src/services/accountRoles";
import type { Booking, BookingStatus } from "../../src/services/bookings";
import { getCustomerBookings } from "../../src/services/bookings";
import { supabase } from "../../src/services/supabase";

type BookingFilter =
  | "all"
  | "pending"
  | "upcoming"
  | "active"
  | "completed"
  | "cancelled";

const FILTERS: Array<[BookingFilter, string]> = [
  ["all", "All"],
  ["pending", "Pending"],
  ["upcoming", "Upcoming"],
  ["active", "Active"],
  ["completed", "Completed"],
  ["cancelled", "Cancelled"],
];

function isUpcoming(booking: Booking): boolean {
  return (
    booking.status === "accepted" &&
    new Date(`${booking.preferred_date}T${booking.preferred_time}`).getTime() >=
      Date.now()
  );
}

function matchesFilter(booking: Booking, filter: BookingFilter): boolean {
  if (filter === "all") return true;
  if (filter === "pending") return booking.status === "pending";
  if (filter === "upcoming") return isUpcoming(booking);
  if (filter === "active") {
    return booking.status === "accepted" || booking.status === "in_progress";
  }
  if (filter === "completed") return booking.status === "completed";
  return booking.status === "cancelled" || booking.status === "rejected";
}

function BookingCard({ booking }: { booking: Booking }) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() =>
        router.push({
          pathname: "/(customer)/booking/details/[id]",
          params: { id: booking.id },
        })
      }
      accessibilityRole="button"
    >
      <View style={styles.cardHeader}>
        <Text style={styles.provider} numberOfLines={1}>
          {booking.provider_name}
        </Text>
        <BookingStatusBadge status={booking.status} />
      </View>
      <Text style={styles.service}>{booking.service_required}</Text>
      <Text style={styles.detail}>
        {booking.preferred_date} at {booking.preferred_time.slice(0, 5)}
      </Text>
      <Text style={styles.detail} numberOfLines={1}>
        {booking.customer_location}
      </Text>
      <Text style={styles.open}>View details →</Text>
    </TouchableOpacity>
  );
}

export default function CustomerBookingsScreen() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filter, setFilter] = useState<BookingFilter>("all");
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
      if (!(await getCurrentAccountRoles()).includes("customer")) {
        setErrorMessage("Customer booking access is not available.");
        return;
      }
      setBookings(await getCustomerBookings(user.id));
    } catch {
      setErrorMessage("Your bookings could not be loaded. Please try again.");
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
        <BrandName />
        <Text style={styles.title}>My bookings</Text>
      </View>
      <FlatList
        data={visibleBookings}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <BookingCard booking={item} />}
        contentContainerStyle={styles.list}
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
                  style={[styles.filterChip, filter === key && styles.filterChipSelected]}
                  onPress={() => setFilter(key)}
                >
                  <Text
                    style={[
                      styles.filterText,
                      filter === key && styles.filterTextSelected,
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
                <Text style={styles.muted}>Loading your bookings...</Text>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !loading && !errorMessage ? (
            <View style={styles.state}>
              <Text style={styles.emptyTitle}>
                {bookings.length ? "No bookings in this section" : "No bookings yet"}
              </Text>
              <Text style={styles.muted}>
                {bookings.length
                  ? "Choose another status filter to see more."
                  : "When you request a professional, your booking will appear here."}
              </Text>
              {!bookings.length ? (
                <TouchableOpacity
                  style={styles.exploreButton}
                  onPress={() => router.push("/(customer)/explore")}
                >
                  <Text style={styles.exploreText}>Explore professionals</Text>
                </TouchableOpacity>
              ) : null}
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
      <CustomerBottomNav active="bookings" />
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 10 },
  title: { color: colors.textDark, fontSize: 24, fontWeight: "700", marginTop: 4 },
  list: { paddingHorizontal: 18, paddingBottom: 18, flexGrow: 1 },
  filters: { paddingVertical: 9, gap: 7 },
  filterChip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.border },
  filterChipSelected: { backgroundColor: colors.primaryLight },
  filterText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  filterTextSelected: { color: colors.primaryStrong },
  card: { padding: 15, marginTop: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.white },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  provider: { flex: 1, color: colors.textDark, fontSize: 15, fontWeight: "700" },
  service: { color: colors.textMedium, fontSize: 14, fontWeight: "600", marginTop: 9 },
  detail: { color: colors.textMuted, fontSize: 12, marginTop: 5 },
  open: { color: colors.primaryDark, fontSize: 12, fontWeight: "700", marginTop: 10 },
  state: { alignItems: "center", justifyContent: "center", paddingHorizontal: 24, paddingVertical: 26 },
  error: { color: colors.errorDark, fontSize: 14, textAlign: "center" },
  retry: { color: colors.primaryDark, fontWeight: "700", marginTop: 10 },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 7 },
  emptyTitle: { color: colors.textDark, fontSize: 17, fontWeight: "700", textAlign: "center" },
  exploreButton: { marginTop: 15, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.primary },
  exploreText: { color: colors.white, fontSize: 13, fontWeight: "700" },
});
