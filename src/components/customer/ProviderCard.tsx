import { useAppTheme } from "../../theme/AppTheme";
import type { AppColors } from "../../theme/AppTheme";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { ApprovedProvider } from "../../services/customerDiscovery";

interface ProviderCardProps {
  provider: ApprovedProvider;
  onPress: () => void;
  horizontal?: boolean;
}

export function ProviderCard({
  provider,
  onPress,
  horizontal = false,
}: ProviderCardProps) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const location = [provider.city, provider.region].filter(Boolean).join(", ");
  const price =
    provider.starting_price === null
      ? null
      : `${provider.currency} ${provider.starting_price}${
          provider.pricing_type === "hourly" ? " / hour" : " starting price"
        }`;

  return (
    <TouchableOpacity
      style={[styles.card, !horizontal && styles.verticalCard]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`View ${provider.full_name}'s professional profile`}
    >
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
      <View style={styles.content}>
        <View style={styles.nameRow}>
          <Text numberOfLines={1} style={styles.name}>
            {provider.full_name}
          </Text>
          <Text style={styles.approved}>✓ Approved</Text>
        </View>
        <Text numberOfLines={1} style={styles.title}>
          {provider.professional_title || provider.primary_profession || "Service professional"}
        </Text>
        {provider.primary_profession ? (
          <Text numberOfLines={1} style={styles.profession}>
            {provider.primary_profession}
          </Text>
        ) : null}
        {provider.years_experience !== null ? (
          <Text style={styles.experience}>
            {provider.years_experience}{" "}
            {provider.years_experience === 1 ? "year" : "years"} experience
          </Text>
        ) : null}
        {location ? <Text style={styles.location}>📍 {location}</Text> : null}
        {price ? <Text style={styles.price}>{price}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  card: {
    width: 285,
    minHeight: 142,
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    marginRight: 12,
    borderRadius: 15,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  verticalCard: { width: "100%", marginRight: 0 },
  avatar: { width: 62, height: 62, borderRadius: 31, backgroundColor: colors.primaryLight },
  avatarPlaceholder: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: { color: colors.primaryDark, fontSize: 22, fontWeight: "700" },
  content: { flex: 1, marginLeft: 12 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  name: { flexShrink: 1, color: colors.textDark, fontSize: 15, fontWeight: "700" },
  approved: { color: colors.primaryDark, fontSize: 10, fontWeight: "700" },
  title: { color: colors.textBody, fontSize: 13, marginTop: 4 },
  profession: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  experience: { color: colors.textMuted, fontSize: 12, marginTop: 3 },
  location: { color: colors.textMuted, fontSize: 12, marginTop: 5 },
  price: { color: colors.primaryDark, fontSize: 12, fontWeight: "700", marginTop: 5 },
});
