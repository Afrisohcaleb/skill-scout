import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { BookingStatusBadge } from "../../../../src/components/BookingStatusBadge";
import {
  getBookingDetails,
  transitionBooking,
} from "../../../../src/services/bookings";
import type {
  BookingDetails,
} from "../../../../src/services/bookings";
import { supabase } from "../../../../src/services/supabase";

type BookingAction = "accept" | "reject" | "start" | "complete" | "cancel";

export default function BookingDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [booking, setBooking] = useState<BookingDetails | null>(null);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const loadBooking = useCallback(async () => {
    try {
      const { data: session, error: sessionError } =
        await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session.session?.user) {
        router.replace("/(auth)/login");
        return;
      }
      setUserId(session.session.user.id);
      if (typeof id !== "string" || !id) {
        setErrorMessage("Booking could not be found.");
        return;
      }
      const details = await getBookingDetails(id);
      if (!details) {
        setErrorMessage("Booking could not be found or you do not have access.");
        return;
      }
      setBooking(details);
      setErrorMessage("");
    } catch {
      setErrorMessage("Booking details could not be loaded. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  const isProvider = booking?.provider_user_id === userId;
  const isCustomer = booking?.customer_user_id === userId;
  const actions: Array<{ action: BookingAction; label: string }> = [];
  if (isProvider && booking?.status === "pending") {
    actions.push(
      { action: "accept", label: "Accept request" },
      { action: "reject", label: "Reject request" }
    );
  } else if (isProvider && booking?.status === "accepted") {
    actions.push({ action: "start", label: "Start job" });
  } else if (isProvider && booking?.status === "in_progress") {
    actions.push({ action: "complete", label: "Mark completed" });
  }
  if (isCustomer && (booking?.status === "pending" || booking?.status === "accepted")) {
    actions.push({ action: "cancel", label: "Cancel booking" });
  }

  const performAction = async (
    action: BookingAction,
    reason?: string
  ) => {
    if (!booking || updating) return;
    if (action === "cancel") {
      Alert.alert(
        "Cancel booking?",
        "This booking can no longer be restored.",
        [
          { text: "Keep booking", style: "cancel" },
          {
            text: "Cancel booking",
            style: "destructive",
            onPress: () => void runAction(action),
          },
        ]
      );
      return;
    }
    await runAction(action, reason);
  };

  const runAction = async (action: BookingAction, reason?: string) => {
    if (!booking) return;
    setUpdating(true);
    setErrorMessage("");
    try {
      await transitionBooking(booking.id, action, reason);
      setRejectModalVisible(false);
      setRejectionReason("");
      await loadBooking();
    } catch (error) {
      const message =
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        typeof error.message === "string"
          ? error.message
          : "This booking could not be updated.";
      setErrorMessage(message);
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#16A34A" />
      </View>
    );
  }

  if (!booking) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Booking unavailable</Text>
        <Text style={styles.muted}>{errorMessage}</Text>
        <TouchableOpacity style={styles.actionButton} onPress={() => router.back()}>
          <Text style={styles.primaryText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity style={styles.back} onPress={() => router.back()}>
          <Text style={styles.backText}>‹  Back</Text>
        </TouchableOpacity>
        <Text style={styles.brand}>Skill Scout</Text>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Booking details</Text>
          <BookingStatusBadge status={booking.status} />
        </View>
        <Text style={styles.reference}>
          Reference: {booking.reference}
        </Text>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>People</Text>
          <Detail label="Professional" value={booking.provider_name} />
          {booking.provider_title ? (
            <Detail label="Profession" value={booking.provider_title} />
          ) : null}
          <Detail label="Customer" value={booking.customer_name} />
          {isProvider ? (
            <>
              <Detail label="Customer email" value={booking.customer_email} />
              {booking.customer_phone ? (
                <Detail label="Customer phone" value={booking.customer_phone} />
              ) : null}
            </>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Request</Text>
          <Detail label="Service" value={booking.service_required} />
          <Detail label="Job description" value={booking.job_description} />
          <Detail label="Location" value={booking.customer_location} />
          <Detail
            label="Preferred schedule"
            value={`${booking.preferred_date} at ${booking.preferred_time.slice(0, 5)}`}
          />
          <Detail
            label="Additional notes"
            value={booking.additional_notes || "None"}
          />
          {booking.status === "rejected" && booking.rejection_reason ? (
            <Detail label="Provider's explanation" value={booking.rejection_reason} />
          ) : null}
        </View>

        {booking.attachments.length ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Job images</Text>
            <View style={styles.imageGrid}>
              {booking.attachments.map((attachment) =>
                attachment.photo_url ? (
                  <Image
                    key={attachment.id}
                    source={{ uri: attachment.photo_url }}
                    style={styles.image}
                    accessibilityLabel="Job image"
                  />
                ) : null
              )}
            </View>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Status history</Text>
          {booking.history.map((item) => (
            <View key={item.id} style={styles.historyRow}>
              <View style={styles.timelineDot} />
              <View style={styles.historyCopy}>
                <Text style={styles.historyStatus}>
                  {item.new_status.replace("_", " ")}
                </Text>
                <Text style={styles.muted}>
                  {new Date(item.created_at).toLocaleString()}
                </Text>
                {item.reason ? (
                  <Text style={styles.muted}>{item.reason}</Text>
                ) : null}
              </View>
            </View>
          ))}
        </View>

        {errorMessage ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {errorMessage}
          </Text>
        ) : null}
        {actions.map(({ action, label }) => (
          <TouchableOpacity
            key={action}
            style={[
              styles.actionButton,
              action === "reject" || action === "cancel"
                ? styles.destructive
                : null,
            ]}
            onPress={() =>
              action === "reject"
                ? setRejectModalVisible(true)
                : void performAction(action)
            }
            disabled={updating}
          >
            {updating ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryText}>{label}</Text>
            )}
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Modal
        visible={rejectModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRejectModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.rejectModal}>
            <Text style={styles.sectionTitle}>Reject booking request</Text>
            <Text style={styles.muted}>
              You may include an explanation for the customer.
            </Text>
            <TextInput
              style={styles.reasonInput}
              value={rejectionReason}
              onChangeText={setRejectionReason}
              placeholder="Optional explanation"
              maxLength={1000}
              multiline
              textAlignVertical="top"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.secondary}
                onPress={() => setRejectModalVisible(false)}
              >
                <Text style={styles.secondaryText}>Go back</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.destructive, styles.modalAction]}
                onPress={() => void performAction("reject", rejectionReason)}
                disabled={updating}
              >
                <Text style={styles.primaryText}>Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F9FAFB" },
  content: { padding: 20, paddingBottom: 35 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12, padding: 24, backgroundColor: "#F9FAFB" },
  back: { marginBottom: 13 },
  backText: { color: "#15803D", fontSize: 14, fontWeight: "700" },
  brand: { color: "#16A34A", fontSize: 14, fontWeight: "700" },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  title: { color: "#1F2937", fontSize: 23, fontWeight: "700" },
  reference: { color: "#6B7280", fontSize: 12, marginTop: 4, marginBottom: 12 },
  card: { padding: 15, marginBottom: 11, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 13, backgroundColor: "#FFFFFF" },
  sectionTitle: { color: "#1F2937", fontSize: 15, fontWeight: "700", marginBottom: 8 },
  detailRow: { paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  detailLabel: { color: "#6B7280", fontSize: 11, fontWeight: "600" },
  detailValue: { color: "#1F2937", fontSize: 13, lineHeight: 19, marginTop: 2 },
  imageGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  image: { width: 100, height: 100, borderRadius: 10, backgroundColor: "#F3F4F6" },
  historyRow: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 8 },
  timelineDot: { width: 9, height: 9, marginTop: 4, marginRight: 10, borderRadius: 5, backgroundColor: "#16A34A" },
  historyCopy: { flex: 1 },
  historyStatus: { color: "#1F2937", fontSize: 13, fontWeight: "700", textTransform: "capitalize" },
  muted: { color: "#6B7280", fontSize: 12, lineHeight: 18, marginTop: 2 },
  error: { color: "#B91C1C", fontSize: 13, marginVertical: 8 },
  actionButton: { height: 48, alignItems: "center", justifyContent: "center", marginTop: 10, borderRadius: 11, backgroundColor: "#16A34A" },
  destructive: { backgroundColor: "#DC2626" },
  primaryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  modalBackdrop: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "rgba(17, 24, 39, 0.45)" },
  rejectModal: { padding: 19, borderRadius: 16, backgroundColor: "#FFFFFF" },
  reasonInput: { minHeight: 90, padding: 12, marginTop: 12, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 10, color: "#1F2937" },
  modalActions: { flexDirection: "row", gap: 9, marginTop: 13 },
  secondary: { flex: 1, height: 45, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "#F3F4F6" },
  secondaryText: { color: "#374151", fontSize: 13, fontWeight: "700" },
  modalAction: { flex: 1, marginTop: 0 },
});
