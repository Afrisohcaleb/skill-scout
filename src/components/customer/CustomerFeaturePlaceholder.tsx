import { useAppTheme } from "../../theme/AppTheme";
import type { AppColors } from "../../theme/AppTheme";
import { router } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CustomerBottomNav } from "./CustomerBottomNav";
import type { CustomerTab } from "./CustomerBottomNav";
import { BrandName } from "../BrandName";

interface CustomerFeaturePlaceholderProps {
  title: string;
  active: CustomerTab;
}

export function CustomerFeaturePlaceholder({
  title,
  active,
}: CustomerFeaturePlaceholderProps) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <View style={styles.screen}>
      <View style={styles.content}>
        <BrandName size="large" style={styles.brandLogo} />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>
          This section is not available yet. You can continue exploring
          professionals and services.
        </Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => router.replace("/(customer)/explore")}
        >
          <Text style={styles.buttonText}>Explore services</Text>
        </TouchableOpacity>
      </View>
      <CustomerBottomNav active={active} />
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flex: 1,
    padding: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  brandLogo: { marginBottom: 26 },
  title: { color: colors.textDark, fontSize: 25, fontWeight: "700" },
  message: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 10,
  },
  button: {
    marginTop: 22,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  buttonText: { color: colors.white, fontSize: 15, fontWeight: "700" },
});
