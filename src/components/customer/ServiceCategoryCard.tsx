import { StyleSheet, Text, TouchableOpacity } from "react-native";
import { getServiceCategoryPresentation } from "../../constants/serviceCategories";
import type { ServiceCategory } from "../../services/customerDiscovery";

interface ServiceCategoryCardProps {
  category: ServiceCategory;
  onPress: (category: ServiceCategory) => void;
  compact?: boolean;
  selected?: boolean;
}

export function ServiceCategoryCard({
  category,
  onPress,
  compact = false,
  selected = false,
}: ServiceCategoryCardProps) {
  const presentation = getServiceCategoryPresentation(category.name);

  return (
    <TouchableOpacity
      style={[
        styles.card,
        compact && styles.compactCard,
        selected && styles.selectedCard,
      ]}
      onPress={() => onPress(category)}
      accessibilityRole="button"
      accessibilityLabel={`Explore ${presentation.label}`}
    >
      <Text style={[styles.icon, compact && styles.compactIcon]}>
        {presentation.icon}
      </Text>
      <Text
        numberOfLines={2}
        style={[styles.label, compact && styles.compactLabel]}
      >
        {presentation.label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "31.5%",
    minHeight: 105,
    marginBottom: 10,
    paddingHorizontal: 8,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  compactCard: {
    width: 140,
    minHeight: 75,
    marginBottom: 0,
    flexDirection: "row",
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  selectedCard: { borderColor: "#16A34A", backgroundColor: "#DCFCE7" },
  icon: { fontSize: 26, marginBottom: 8 },
  compactIcon: { fontSize: 21, marginBottom: 0, marginRight: 8 },
  label: {
    color: "#1F2937",
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
    lineHeight: 16,
  },
  compactLabel: { flex: 1, textAlign: "left" },
});
