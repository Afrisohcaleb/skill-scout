import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Appearance } from "react-native";
import type { PropsWithChildren } from "react";

export type ThemePreference = "system" | "light" | "dark";

export interface AppColors {
  primary: string;
  primaryDark: string;
  primaryStrong: string;
  primaryLight: string;
  primaryTint: string;
  white: string;
  background: string;
  surface: string;
  surfaceMuted: string;
  error: string;
  errorDark: string;
  errorBackground: string;
  textDark: string;
  textBody: string;
  textMedium: string;
  textMuted: string;
  textLight: string;
  border: string;
  borderMuted: string;
  selectedBorder: string;
  statusPendingBackground: string;
  statusPendingText: string;
  statusAcceptedBackground: string;
  statusAcceptedText: string;
  statusRejectedBackground: string;
  statusRejectedText: string;
  statusProgressBackground: string;
  statusProgressText: string;
  statusCompletedBackground: string;
  statusCompletedText: string;
  statusCancelledBackground: string;
  statusCancelledText: string;
}

const lightColors: AppColors = {
  primary: "#16A34A",
  primaryDark: "#15803D",
  primaryStrong: "#166534",
  primaryLight: "#DCFCE7",
  primaryTint: "#F0FDF4",
  white: "#FFFFFF",
  background: "#F9FAFB",
  surface: "#FFFFFF",
  surfaceMuted: "#F3F4F6",
  error: "#DC2626",
  errorDark: "#B91C1C",
  errorBackground: "#FEF2F2",
  textDark: "#1F2937",
  textBody: "#4B5563",
  textMedium: "#374151",
  textMuted: "#6B7280",
  textLight: "#9CA3AF",
  border: "#E5E7EB",
  borderMuted: "#F3F4F6",
  selectedBorder: "#86EFAC",
  statusPendingBackground: "#FEF3C7",
  statusPendingText: "#92400E",
  statusAcceptedBackground: "#DBEAFE",
  statusAcceptedText: "#1D4ED8",
  statusRejectedBackground: "#FEE2E2",
  statusRejectedText: "#B91C1C",
  statusProgressBackground: "#EDE9FE",
  statusProgressText: "#6D28D9",
  statusCompletedBackground: "#DCFCE7",
  statusCompletedText: "#166534",
  statusCancelledBackground: "#F3F4F6",
  statusCancelledText: "#4B5563",
};

const darkColors: AppColors = {
  primary: "#4ADE80",
  primaryDark: "#86EFAC",
  primaryStrong: "#BBF7D0",
  primaryLight: "#153B27",
  primaryTint: "#102C1E",
  white: "#111827",
  background: "#0B1220",
  surface: "#111827",
  surfaceMuted: "#1F2937",
  error: "#F87171",
  errorDark: "#FCA5A5",
  errorBackground: "#3B1D25",
  textDark: "#F9FAFB",
  textBody: "#D1D5DB",
  textMedium: "#E5E7EB",
  textMuted: "#9CA3AF",
  textLight: "#6B7280",
  border: "#374151",
  borderMuted: "#273244",
  selectedBorder: "#166534",
  statusPendingBackground: "#453819",
  statusPendingText: "#FDE68A",
  statusAcceptedBackground: "#172E4A",
  statusAcceptedText: "#93C5FD",
  statusRejectedBackground: "#451F28",
  statusRejectedText: "#FCA5A5",
  statusProgressBackground: "#33265A",
  statusProgressText: "#C4B5FD",
  statusCompletedBackground: "#153B27",
  statusCompletedText: "#BBF7D0",
  statusCancelledBackground: "#273244",
  statusCancelledText: "#D1D5DB",
};

const STORAGE_KEY = "skill-scout:theme-preference";

interface ThemeContextValue {
  colors: AppColors;
  isDark: boolean;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function AppThemeProvider({ children }: PropsWithChildren) {
  const [preference, updatePreference] = useState<ThemePreference>("system");
  const [systemScheme, setSystemScheme] = useState(Appearance.getColorScheme());

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (
          active &&
          (saved === "system" || saved === "light" || saved === "dark")
        ) {
          updatePreference(saved);
        }
      })
      .catch(() => {
        if (active) {
          updatePreference("system");
        }
      });

    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const setPreference = useCallback(async (nextPreference: ThemePreference) => {
    await AsyncStorage.setItem(STORAGE_KEY, nextPreference);
    updatePreference(nextPreference);
  }, []);

  const isDark =
    preference === "system"
      ? systemScheme === "dark"
      : preference === "dark";
  const value = useMemo(
    () => ({
      colors: isDark ? darkColors : lightColors,
      isDark,
      preference,
      setPreference,
    }),
    [isDark, preference, setPreference]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error("useAppTheme must be used inside AppThemeProvider.");
  }
  return value;
}
