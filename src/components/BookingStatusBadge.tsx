import { StyleSheet, Text, View } from "react-native";
import type { BookingStatus } from "../services/bookings";
import { useAppTheme } from "../theme/AppTheme";

interface BookingStatusBadgeProps {
  status: BookingStatus;
}

export function BookingStatusBadge({ status }: BookingStatusBadgeProps) {
  const { colors } = useAppTheme();
  const badgeColors = {
    pending: {
      backgroundColor: colors.statusPendingBackground,
      color: colors.statusPendingText,
    },
    accepted: {
      backgroundColor: colors.statusAcceptedBackground,
      color: colors.statusAcceptedText,
    },
    rejected: {
      backgroundColor: colors.statusRejectedBackground,
      color: colors.statusRejectedText,
    },
    in_progress: {
      backgroundColor: colors.statusProgressBackground,
      color: colors.statusProgressText,
    },
    completed: {
      backgroundColor: colors.statusCompletedBackground,
      color: colors.statusCompletedText,
    },
    cancelled: {
      backgroundColor: colors.statusCancelledBackground,
      color: colors.statusCancelledText,
    },
  }[status];

  return (
    <View style={[styles.badge, { backgroundColor: badgeColors.backgroundColor }]}>
      <Text style={[styles.text, { color: badgeColors.color }]}>
        {status.replace("_", " ")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12 },
  text: { fontSize: 10, fontWeight: "700", textTransform: "capitalize" },
});
