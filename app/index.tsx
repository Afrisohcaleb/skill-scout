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

const { width } = Dimensions.get("window");

const COLORS = {
  primary: "#16A34A",
  primaryDark: "#15803D",
  primaryLight: "#DCFCE7",
  white: "#FFFFFF",
  textDark: "#1F2937",
  textMuted: "#6B7280",
  textLight: "#9CA3AF",
  background: "#F9FAFB",
  border: "#E5E7EB",
};

function BrandIcon() {
  return (
    <View style={styles.iconContainer}>
      <View style={styles.iconOuter}>
        <View style={styles.iconInner}>
          {/* Magnifier circle */}
          <View style={styles.magnifierCircle} />
          {/* Magnifier handle */}
          <View style={styles.magnifierHandle} />
          {/* Person silhouette dot */}
          <View style={styles.personDot} />
          {/* Person body */}
          <View style={styles.personBody} />
        </View>
      </View>
    </View>
  );
}

interface FeatureItemProps {
  emoji: string;
  text: string;
}

function FeatureItem({ emoji, text }: FeatureItemProps) {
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
  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Top section */}
        <View style={styles.topSection}>
          <BrandIcon />

          <Text style={styles.brandName}>Skill Scout</Text>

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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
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
  iconContainer: {
    marginBottom: 20,
  },
  iconOuter: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    ...Platform.select({
      ios: {
        shadowColor: COLORS.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  iconInner: {
    width: 56,
    height: 56,
    position: "relative",
  },
  magnifierCircle: {
    position: "absolute",
    top: 4,
    left: 4,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 3.5,
    borderColor: COLORS.primary,
    backgroundColor: "transparent",
  },
  magnifierHandle: {
    position: "absolute",
    top: 30,
    left: 30,
    width: 14,
    height: 3.5,
    backgroundColor: COLORS.primary,
    borderRadius: 2,
    transform: [{ rotate: "45deg" }],
  },
  personDot: {
    position: "absolute",
    top: 8,
    right: 6,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.primaryDark,
  },
  personBody: {
    position: "absolute",
    top: 20,
    right: 4,
    width: 14,
    height: 8,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    backgroundColor: COLORS.primaryDark,
  },
  brandName: {
    fontSize: 30,
    fontWeight: "700",
    color: COLORS.primary,
    letterSpacing: 0.5,
    marginBottom: 20,
  },
  heading: {
    fontSize: 22,
    fontWeight: "700",
    color: COLORS.textDark,
    textAlign: "center",
    lineHeight: 30,
    marginBottom: 12,
  },
  description: {
    fontSize: 15,
    color: COLORS.textMuted,
    textAlign: "center",
    lineHeight: 22,
    maxWidth: width * 0.85,
  },

  /* ── Features section ── */
  featuresSection: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 20,
    marginBottom: 32,
    borderWidth: 1,
    borderColor: COLORS.border,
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
    backgroundColor: COLORS.primaryLight,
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
    color: COLORS.textDark,
  },

  /* ── Actions section ── */
  actionsSection: {
    gap: 12,
    marginBottom: 32,
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    ...Platform.select({
      ios: {
        shadowColor: COLORS.primary,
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
    color: COLORS.white,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  secondaryButton: {
    backgroundColor: COLORS.white,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  secondaryButtonText: {
    color: COLORS.primary,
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
    backgroundColor: COLORS.border,
    marginBottom: 14,
  },
  footerText: {
    fontSize: 13,
    color: COLORS.textLight,
    textAlign: "center",
    fontStyle: "italic",
    letterSpacing: 0.2,
  },
});
