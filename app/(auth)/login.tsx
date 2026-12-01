import { useAppTheme } from "../../src/theme/AppTheme";
import type { AppColors } from "../../src/theme/AppTheme";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import {
  getAuthErrorMessage,
  sendPasswordReset,
  signInWithEmail,
} from "../../src/services/auth";
import { navigateToAccountHome } from "../../src/services/accountRoles";
import { BrandName } from "../../src/components/BrandName";
import {
  getRememberSessionPreference,
  setRememberSessionPreference,
  supabase,
} from "../../src/services/supabase";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getRememberSessionPreference()
      .then(setRememberMe)
      .catch(() => {
        setRequestError("Could not load your session preference.");
      });
  }, []);

  const validateEmail = (): boolean => {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setErrors((previous) => ({
        ...previous,
        email: "Email address is required.",
      }));
      return false;
    }
    if (!emailPattern.test(normalizedEmail)) {
      setErrors((previous) => ({
        ...previous,
        email: "Enter a valid email address.",
      }));
      return false;
    }

    setErrors((previous) => ({ ...previous, email: "" }));
    return true;
  };

  const handleLogin = async () => {
    if (loading) {
      return;
    }

    const emailIsValid = validateEmail();
    const nextErrors = {
      ...errors,
      password: password ? "" : "Password is required.",
    };
    setErrors(nextErrors);
    setRequestError("");
    setNotice("");

    if (!emailIsValid || !password) {
      return;
    }

    setLoading(true);
    try {
      await setRememberSessionPreference(rememberMe);
      const { user } = await signInWithEmail(email, password);

      if (!user) {
        setRequestError("We couldn't sign you in. Please try again.");
        return;
      }

      await navigateToAccountHome(user);
    } catch (error) {
      setRequestError(getAuthErrorMessage(error, "login"));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (resetLoading || !validateEmail()) {
      return;
    }

    setResetLoading(true);
    setRequestError("");
    setNotice("");
    try {
      await sendPasswordReset(email);
      setNotice("If an account exists for this email, a reset link is on its way.");
    } catch (error) {
      setRequestError(getAuthErrorMessage(error, "reset"));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <BrandName size="large" style={styles.brandLogo} />
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>Log in to your Skill Scout account</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email Address</Text>
            <TextInput
              style={[styles.input, errors.email ? styles.inputError : null]}
              placeholder="you@example.com"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setErrors((previous) => ({ ...previous, email: "" }));
                setRequestError("");
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              returnKeyType="next"
              accessibilityLabel="Email address"
            />
            {errors.email ? (
              <Text style={styles.errorText}>{errors.email}</Text>
            ) : null}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.passwordContainer}>
              <TextInput
                style={[
                  styles.input,
                  styles.passwordInput,
                  errors.password ? styles.inputError : null,
                ]}
                placeholder="Enter your password"
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  setErrors((previous) => ({ ...previous, password: "" }));
                  setRequestError("");
                }}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="current-password"
                returnKeyType="go"
                onSubmitEditing={handleLogin}
                accessibilityLabel="Password"
              />
              <TouchableOpacity
                style={styles.passwordToggle}
                onPress={() => setShowPassword((visible) => !visible)}
                accessibilityRole="button"
                accessibilityLabel={
                  showPassword ? "Hide password" : "Show password"
                }
              >
                <Text style={styles.passwordToggleText}>
                  {showPassword ? "Hide" : "Show"}
                </Text>
              </TouchableOpacity>
            </View>
            {errors.password ? (
              <Text style={styles.errorText}>{errors.password}</Text>
            ) : null}
          </View>

          <View style={styles.optionsContainer}>
            <TouchableOpacity
              style={styles.rememberContainer}
              onPress={() => setRememberMe((value) => !value)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: rememberMe }}
            >
              <View
                style={[
                  styles.checkbox,
                  rememberMe && styles.checkboxChecked,
                ]}
              >
                {rememberMe ? <Text style={styles.checkmark}>✓</Text> : null}
              </View>
              <Text style={styles.rememberText}>Remember me</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handlePasswordReset}
              disabled={resetLoading}
              accessibilityRole="button"
            >
              <Text style={styles.forgotText}>
                {resetLoading ? "Sending..." : "Forgot password?"}
              </Text>
            </TouchableOpacity>
          </View>

          {requestError ? (
            <Text accessibilityRole="alert" style={styles.requestError}>
              {requestError}
            </Text>
          ) : null}
          {notice ? (
            <Text accessibilityRole="alert" style={styles.notice}>
              {notice}
            </Text>
          ) : null}

          <TouchableOpacity
            style={[styles.primaryButton, loading && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading}
            accessibilityRole="button"
          >
            {loading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.primaryButtonText}>Log In</Text>
            )}
          </TouchableOpacity>

          <View style={styles.footerLink}>
            <Text style={styles.footerText}>Don't have an account? </Text>
            <TouchableOpacity onPress={() => router.push("/(auth)/register")}>
              <Text style={styles.linkText}>Create account</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop:
      Platform.OS === "android" ? (StatusBar.currentHeight ?? 40) + 16 : 60,
    paddingBottom: 32,
  },
  header: {
    alignItems: "center",
    marginBottom: 40,
  },
  brandLogo: { marginBottom: 20 },
  title: {
    marginBottom: 8,
    color: colors.textDark,
    fontSize: 28,
    fontWeight: "700",
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 16,
    textAlign: "center",
  },
  form: {
    width: "100%",
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    marginBottom: 8,
    color: colors.textDark,
    fontSize: 14,
    fontWeight: "600",
  },
  input: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
    color: colors.textDark,
    fontSize: 16,
  },
  inputError: {
    borderColor: colors.error,
  },
  errorText: {
    marginTop: 5,
    marginLeft: 4,
    color: colors.error,
    fontSize: 12,
  },
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  passwordInput: {
    flex: 1,
    paddingRight: 68,
  },
  passwordToggle: {
    position: "absolute",
    right: 12,
    padding: 8,
  },
  passwordToggleText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: "600",
  },
  optionsContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
    marginBottom: 12,
  },
  rememberContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  checkbox: {
    width: 22,
    height: 22,
    marginRight: 9,
    borderWidth: 2,
    borderColor: colors.textLight,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkmark: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
  },
  rememberText: {
    color: colors.textDark,
    fontSize: 14,
  },
  forgotText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: "600",
  },
  requestError: {
    marginTop: 12,
    color: colors.error,
    fontSize: 14,
    textAlign: "center",
  },
  notice: {
    marginTop: 12,
    color: colors.primary,
    fontSize: 14,
    textAlign: "center",
  },
  primaryButton: {
    minHeight: 54,
    marginTop: 20,
    marginBottom: 16,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  footerLink: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 12,
  },
  footerText: {
    color: colors.textMuted,
    fontSize: 15,
  },
  linkText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: "700",
  },
});
