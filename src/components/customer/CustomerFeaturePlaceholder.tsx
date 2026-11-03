import { router } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CustomerBottomNav } from "./CustomerBottomNav";
import type { CustomerTab } from "./CustomerBottomNav";

interface CustomerFeaturePlaceholderProps {
  title: string;
  active: CustomerTab;
}

export function CustomerFeaturePlaceholder({
  title,
  active,
}: CustomerFeaturePlaceholderProps) {
  return (
    <View style={styles.screen}>
      <View style={styles.content}>
        <Text style={styles.brand}>Skill Scout</Text>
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F9FAFB" },
  content: {
    flex: 1,
    padding: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: { color: "#16A34A", fontSize: 18, fontWeight: "700", marginBottom: 26 },
  title: { color: "#1F2937", fontSize: 25, fontWeight: "700" },
  message: {
    color: "#6B7280",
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
    backgroundColor: "#16A34A",
  },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});
