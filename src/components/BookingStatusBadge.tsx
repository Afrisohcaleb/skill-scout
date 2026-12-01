import { StyleSheet, Text, View } from "react-native";
import type { BookingStatus } from "../services/bookings";

const BADGE_STYLES: Record<
  BookingStatus,
  { backgroundColor: string; color: string }
> = {
  pending: { backgroundColor: "#FEF3C7", color: "#92400E" },
  accepted: { backgroundColor: "#DBEAFE", color: "#1D4ED8" },
  rejected: { backgroundColor: "#FEE2E2", color: "#B91C1C" },
  in_progress: { backgroundColor: "#EDE9FE", color: "#6D28D9" },
  completed: { backgroundColor: "#DCFCE7", color: "#166534" },
  cancelled: { backgroundColor: "#F3F4F6", color: "#4B5563" },
};

interface BookingStatusBadgeProps {
  status: BookingStatus;
}

export function BookingStatusBadge({ status }: BookingStatusBadgeProps) {
  const colors = BADGE_STYLES[status];
  return (
    <View style={[styles.badge, { backgroundColor: colors.backgroundColor }]}>
      <Text style={[styles.text, { color: colors.color }]}>
        {status.replace("_", " ")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12 },
  text: { fontSize: 10, fontWeight: "700", textTransform: "capitalize" },
});
