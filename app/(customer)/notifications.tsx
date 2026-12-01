import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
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
import {
  getBookingNotifications,
  markBookingNotificationRead,
} from "../../src/services/bookings";
import type { BookingNotification } from "../../src/services/bookings";
import { supabase } from "../../src/services/supabase";

export default function BookingNotificationsScreen() {
  const [notifications, setNotifications] = useState<BookingNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const loadNotifications = useCallback(async () => {
    setErrorMessage("");
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!data.session?.user) {
        router.replace("/(auth)/login");
        return;
      }
      setNotifications(await getBookingNotifications());
    } catch {
      setErrorMessage("Notifications could not be loaded. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const openNotification = async (item: BookingNotification) => {
    if (!item.read_at) {
      try {
        await markBookingNotificationRead(item.id);
        setNotifications((current) =>
          current.map((notification) =>
            notification.id === item.id
              ? { ...notification, read_at: new Date().toISOString() }
              : notification
          )
        );
      } catch {
        setErrorMessage("This notification could not be marked as read.");
      }
    }
    if (item.booking_id) {
      router.push({
        pathname: "/(customer)/booking/details/[id]",
        params: { id: item.booking_id },
      });
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>‹  Back</Text>
        </TouchableOpacity>
        <Text style={styles.brand}>Skill Scout</Text>
        <Text style={styles.title}>Notifications</Text>
      </View>
      {errorMessage ? (
        <View style={styles.state}>
          <Text style={styles.error}>{errorMessage}</Text>
          <TouchableOpacity onPress={() => void loadNotifications()}>
            <Text style={styles.retry}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : loading ? (
        <View style={styles.state}>
          <ActivityIndicator size="large" color="#16A34A" />
          <Text style={styles.muted}>Loading notifications...</Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadNotifications();
              }}
              tintColor="#16A34A"
            />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, !item.read_at && styles.unread]}
              onPress={() => void openNotification(item)}
            >
              <Text style={styles.message}>{item.message}</Text>
              <Text style={styles.muted}>
                {new Date(item.created_at).toLocaleString()}
              </Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View style={styles.state}>
              <Text style={styles.emptyTitle}>No notifications yet</Text>
              <Text style={styles.muted}>
                Updates about your booking requests will appear here.
              </Text>
            </View>
          }
        />
      )}
      <CustomerBottomNav active="profile" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F9FAFB" },
  header: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8 },
  back: { color: "#15803D", fontSize: 13, fontWeight: "700", marginBottom: 13 },
  brand: { color: "#16A34A", fontSize: 14, fontWeight: "700" },
  title: { color: "#1F2937", fontSize: 24, fontWeight: "700", marginTop: 4 },
  list: { padding: 18, flexGrow: 1 },
  card: { padding: 15, marginBottom: 10, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 13, backgroundColor: "#FFFFFF" },
  unread: { borderColor: "#86EFAC", backgroundColor: "#F0FDF4" },
  message: { color: "#1F2937", fontSize: 14, lineHeight: 20 },
  muted: { color: "#6B7280", fontSize: 12, marginTop: 6, lineHeight: 18 },
  state: { flex: 1, alignItems: "center", justifyContent: "center", padding: 26 },
  error: { color: "#B91C1C", fontSize: 14, textAlign: "center" },
  retry: { color: "#15803D", fontWeight: "700", marginTop: 10 },
  emptyTitle: { color: "#1F2937", fontSize: 17, fontWeight: "700" },
});
