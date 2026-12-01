import { useAppTheme } from "../../../../src/theme/AppTheme";
import type { AppColors } from "../../../../src/theme/AppTheme";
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
import { BrandName } from "../../../../src/components/BrandName";

type BookingAction = "accept" | "reject" | "start" | "complete" | "cancel";

export default function BookingDetailsScreen() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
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
        <ActivityIndicator size="large" color={colors.primary} />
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
        <BrandName />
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
              <ActivityIndicator color={colors.white} />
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
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 35 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12, padding: 24, backgroundColor: colors.background },
  back: { marginBottom: 13 },
  backText: { color: colors.primaryDark, fontSize: 14, fontWeight: "700" },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  title: { color: colors.textDark, fontSize: 23, fontWeight: "700" },
  reference: { color: colors.textMuted, fontSize: 12, marginTop: 4, marginBottom: 12 },
  card: { padding: 15, marginBottom: 11, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: colors.white },
  sectionTitle: { color: colors.textDark, fontSize: 15, fontWeight: "700", marginBottom: 8 },
  detailRow: { paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: colors.surfaceMuted },
  detailLabel: { color: colors.textMuted, fontSize: 11, fontWeight: "600" },
  detailValue: { color: colors.textDark, fontSize: 13, lineHeight: 19, marginTop: 2 },
  imageGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  image: { width: 100, height: 100, borderRadius: 10, backgroundColor: colors.surfaceMuted },
  historyRow: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 8 },
  timelineDot: { width: 9, height: 9, marginTop: 4, marginRight: 10, borderRadius: 5, backgroundColor: colors.primary },
  historyCopy: { flex: 1 },
  historyStatus: { color: colors.textDark, fontSize: 13, fontWeight: "700", textTransform: "capitalize" },
  muted: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 2 },
  error: { color: colors.errorDark, fontSize: 13, marginVertical: 8 },
  actionButton: { height: 48, alignItems: "center", justifyContent: "center", marginTop: 10, borderRadius: 11, backgroundColor: colors.primary },
  destructive: { backgroundColor: colors.error },
  primaryText: { color: colors.white, fontSize: 14, fontWeight: "700" },
  modalBackdrop: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "rgba(17, 24, 39, 0.45)" },
  rejectModal: { padding: 19, borderRadius: 16, backgroundColor: colors.white },
  reasonInput: { minHeight: 90, padding: 12, marginTop: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 10, color: colors.textDark },
  modalActions: { flexDirection: "row", gap: 9, marginTop: 13 },
  secondary: { flex: 1, height: 45, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: colors.surfaceMuted },
  secondaryText: { color: colors.textMedium, fontSize: 13, fontWeight: "700" },
  modalAction: { flex: 1, marginTop: 0 },
});
