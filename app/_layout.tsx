import { Stack } from "expo-router";
import { AppThemeProvider } from "../src/theme/AppTheme";

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </AppThemeProvider>
  );
}
