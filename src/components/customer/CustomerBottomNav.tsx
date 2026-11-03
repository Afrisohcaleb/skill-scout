import { router } from "expo-router";
import type { Href } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export type CustomerTab = "home" | "explore" | "bookings" | "messages" | "profile";

const TABS: Array<{
  key: CustomerTab;
  label: string;
  icon: string;
  path: Href;
}> = [
  { key: "home", label: "Home", icon: "⌂", path: "/(customer)/home" },
  { key: "explore", label: "Explore", icon: "⌕", path: "/(customer)/explore" },
  { key: "bookings", label: "Bookings", icon: "▣", path: "/(customer)/bookings" },
  { key: "messages", label: "Messages", icon: "✉", path: "/(customer)/messages" },
  { key: "profile", label: "Profile", icon: "◉", path: "/(customer)/profile" },
];

interface CustomerBottomNavProps {
  active: CustomerTab;
}

export function CustomerBottomNav({ active }: CustomerBottomNavProps) {
  return (
    <View style={styles.container}>
      {TABS.map((tab) => {
        const selected = tab.key === active;
        return (
          <TouchableOpacity
            key={tab.key}
            style={styles.tab}
            onPress={() => router.replace(tab.path)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
          >
            <Text style={[styles.icon, selected && styles.selected]}>
              {tab.icon}
            </Text>
            <Text style={[styles.label, selected && styles.selected]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    paddingTop: 9,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
  icon: { color: "#9CA3AF", fontSize: 21, lineHeight: 24 },
  label: { color: "#9CA3AF", fontSize: 10, fontWeight: "500" },
  selected: { color: "#16A34A", fontWeight: "700" },
});
