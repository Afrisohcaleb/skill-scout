import { StyleSheet, Text } from "react-native";
import type { TextStyle } from "react-native";
import { useAppTheme } from "../theme/AppTheme";

interface BrandNameProps {
  size?: "small" | "large";
  style?: TextStyle;
}

export function BrandName({ size = "small", style }: BrandNameProps) {
  const { colors } = useAppTheme();
  return (
    <Text
      style={[
        styles.name,
        { color: colors.primaryDark },
        size === "large" && styles.large,
        style,
      ]}
      accessibilityRole="header"
    >
      Skill Scout
    </Text>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 20, fontWeight: "700" },
  large: { fontSize: 26 },
});
