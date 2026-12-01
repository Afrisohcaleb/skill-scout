import { useAppTheme } from "../src/theme/AppTheme";
import type { AppColors } from "../src/theme/AppTheme";
import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  Dimensions,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { BrandName } from "../src/components/BrandName";

const { width } = Dimensions.get("window");

interface FeatureItemProps {
  emoji: string;
  text: string;
}

function FeatureItem({ emoji, text }: FeatureItemProps) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <View style={styles.featureItem}>
      <View style={styles.featureBadge}>
        <Text style={styles.featureEmoji}>{emoji}</Text>
      </View>
      <Text style={styles.featureText}>{text}</Text>
    </View>
  );
}

export default function Index() {
  const { colors, isDark } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <View style={styles.container}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Top section */}
        <View style={styles.topSection}>
          <BrandName size="large" />

          <Text style={styles.heading}>
            Find the Right Professional{"\n"}for Every Job.
          </Text>

          <Text style={styles.description}>
            Discover trusted skilled professionals around you. Connect, book and
            get your work done with ease.
          </Text>
        </View>

        {/* Features section */}
        <View style={styles.featuresSection}>
          <FeatureItem emoji="🔍" text="Find skilled professionals" />
          <FeatureItem emoji="⚖️" text="Compare service providers" />
          <FeatureItem emoji="📅" text="Book services easily" />
        </View>

        {/* Actions section */}
        <View style={styles.actionsSection}>
          <TouchableOpacity
            style={styles.primaryButton}
            activeOpacity={0.85}
            onPress={() => router.push("/(auth)/register")}
          >
            <Text style={styles.primaryButtonText}>Get Started</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            activeOpacity={0.85}
            onPress={() => router.push("/(auth)/login")}
          >
            <Text style={styles.secondaryButtonText}>Log In</Text>
          </TouchableOpacity>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <View style={styles.footerDivider} />
          <Text style={styles.footerText}>
            Your Skills. Your Community. Your Solution.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight ?? 40) + 16 : 60,
    paddingBottom: 32,
    paddingHorizontal: 24,
    justifyContent: "space-between",
  },

  /* ── Top section ── */
  topSection: {
    alignItems: "center",
    marginBottom: 24,
  },
  heading: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.textDark,
    textAlign: "center",
    lineHeight: 30,
    marginBottom: 12,
  },
  description: {
    fontSize: 15,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 22,
    maxWidth: width * 0.85,
  },

  /* ── Features section ── */
  featuresSection: {
    backgroundColor: colors.white,
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 20,
    marginBottom: 32,
    borderWidth: 1,
    borderColor: colors.border,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  featureItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
  },
  featureBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  featureEmoji: {
    fontSize: 18,
  },
  featureText: {
    fontSize: 15,
    fontWeight: "500",
    color: colors.textDark,
  },

  /* ── Actions section ── */
  actionsSection: {
    gap: 12,
    marginBottom: 32,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    ...Platform.select({
      ios: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  secondaryButton: {
    backgroundColor: colors.white,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.3,
  },

  /* ── Footer ── */
  footer: {
    alignItems: "center",
  },
  footerDivider: {
    width: 48,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 14,
  },
  footerText: {
    fontSize: 13,
    color: colors.textLight,
    textAlign: "center",
    fontStyle: "italic",
    letterSpacing: 0.2,
  },
});
