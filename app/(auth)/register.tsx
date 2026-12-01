import { useAppTheme } from "../../src/theme/AppTheme";
import type { AppColors } from "../../src/theme/AppTheme";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
  registerWithEmail,
} from "../../src/services/auth";
import { navigateToAccountHome, setActiveAccountMode } from "../../src/services/accountRoles";
import { BrandName } from "../../src/components/BrandName";
import type { SignUpFormData } from "../../src/types/auth.types";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\+?[0-9\s().-]+$/;

export default function RegisterScreen() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [formData, setFormData] = useState<SignUpFormData>({
    full_name: "",
    email: "",
    phone_number: "",
    password: "",
    confirm_password: "",
    account_type: "customer",
    accept_terms: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const updateField = <K extends keyof SignUpFormData>(
    field: K,
    value: SignUpFormData[K]
  ) => {
    setFormData((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: "" }));
    setRequestError("");
  };

  const validateForm = (): boolean => {
    const nextErrors: Record<string, string> = {};
    const email = formData.email.trim();
    const phone = formData.phone_number.trim();
    const phoneDigits = phone.replace(/\D/g, "");

    if (!formData.full_name.trim()) {
      nextErrors.full_name = "Full name is required.";
    }
    if (!email) {
      nextErrors.email = "Email address is required.";
    } else if (!emailPattern.test(email)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!phone) {
      nextErrors.phone_number = "Phone number is required.";
    } else if (
      !phonePattern.test(phone) ||
      phoneDigits.length < 7 ||
      phoneDigits.length > 15
    ) {
      nextErrors.phone_number =
        "Enter a valid phone number with 7 to 15 digits.";
    }
    if (!formData.password) {
      nextErrors.password = "Password is required.";
    } else if (formData.password.length < 8) {
      nextErrors.password = "Password must be at least 8 characters.";
    }
    if (!formData.confirm_password) {
      nextErrors.confirm_password = "Please confirm your password.";
    } else if (formData.password !== formData.confirm_password) {
      nextErrors.confirm_password = "Passwords do not match.";
    }
    if (!formData.accept_terms) {
      nextErrors.accept_terms = "Accept the Terms and Conditions to continue.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleRegister = async () => {
    if (loading || !validateForm()) {
      return;
    }

    setLoading(true);
    setRequestError("");

    try {
      const { user, session } = await registerWithEmail({
        fullName: formData.full_name,
        email: formData.email,
        phoneNumber: formData.phone_number,
        password: formData.password,
        accountType: formData.account_type,
      });

      if (!user) {
        throw new Error("No user was returned after registration.");
      }

      if (!session) {
        Alert.alert(
          "Check your email",
          "Your account has been created. Confirm your email address before signing in.",
          [{ text: "Go to login", onPress: () => router.replace("/(auth)/login") }]
        );
        return;
      }

      await setActiveAccountMode(user.id, formData.account_type);

      Alert.alert("Account created", "Your Skill Scout account is ready.", [
        {
          text: "Continue",
          onPress: () => void navigateToAccountHome(user),
        },
      ]);
    } catch (error) {
      setRequestError(getAuthErrorMessage(error, "register"));
    } finally {
      setLoading(false);
    }
  };

  const renderError = (field: string) =>
    errors[field] ? <Text style={styles.errorText}>{errors[field]}</Text> : null;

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
          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.subtitle}>Join Skill Scout today</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Full Name</Text>
            <TextInput
              style={[styles.input, errors.full_name ? styles.inputError : null]}
              placeholder="Your full name"
              value={formData.full_name}
              onChangeText={(value) => updateField("full_name", value)}
              autoCapitalize="words"
              autoComplete="name"
              returnKeyType="next"
              accessibilityLabel="Full name"
            />
            {renderError("full_name")}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email Address</Text>
            <TextInput
              style={[styles.input, errors.email ? styles.inputError : null]}
              placeholder="you@example.com"
              value={formData.email}
              onChangeText={(value) => updateField("email", value)}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              returnKeyType="next"
              accessibilityLabel="Email address"
            />
            {renderError("email")}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              style={[
                styles.input,
                errors.phone_number ? styles.inputError : null,
              ]}
              placeholder="+1 555 123 4567"
              value={formData.phone_number}
              onChangeText={(value) => updateField("phone_number", value)}
              keyboardType="phone-pad"
              autoComplete="tel"
              returnKeyType="next"
              accessibilityLabel="Phone number"
            />
            {renderError("phone_number")}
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
                placeholder="At least 8 characters"
                value={formData.password}
                onChangeText={(value) => updateField("password", value)}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="new-password"
                returnKeyType="next"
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
            {renderError("password")}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Confirm Password</Text>
            <View style={styles.passwordContainer}>
              <TextInput
                style={[
                  styles.input,
                  styles.passwordInput,
                  errors.confirm_password ? styles.inputError : null,
                ]}
                placeholder="Enter your password again"
                value={formData.confirm_password}
                onChangeText={(value) =>
                  updateField("confirm_password", value)
                }
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
                autoComplete="new-password"
                returnKeyType="done"
                onSubmitEditing={handleRegister}
                accessibilityLabel="Confirm password"
              />
              <TouchableOpacity
                style={styles.passwordToggle}
                onPress={() =>
                  setShowConfirmPassword((visible) => !visible)
                }
                accessibilityRole="button"
                accessibilityLabel={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
              >
                <Text style={styles.passwordToggleText}>
                  {showConfirmPassword ? "Hide" : "Show"}
                </Text>
              </TouchableOpacity>
            </View>
            {renderError("confirm_password")}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Account Type</Text>
            <View style={styles.accountTypeContainer}>
              {(
                [
                  ["customer", "Customer"],
                  ["provider", "Service Provider"],
                ] as const
              ).map(([accountType, label]) => (
                <TouchableOpacity
                  key={accountType}
                  style={[
                    styles.accountTypeButton,
                    formData.account_type === accountType &&
                      styles.accountTypeButtonSelected,
                  ]}
                  onPress={() => updateField("account_type", accountType)}
                  accessibilityRole="radio"
                  accessibilityState={{
                    selected: formData.account_type === accountType,
                  }}
                >
                  <Text
                    style={[
                      styles.accountTypeText,
                      formData.account_type === accountType &&
                        styles.accountTypeTextSelected,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <TouchableOpacity
            style={styles.termsContainer}
            onPress={() =>
              updateField("accept_terms", !formData.accept_terms)
            }
            accessibilityRole="checkbox"
            accessibilityState={{ checked: formData.accept_terms }}
          >
            <View
              style={[
                styles.checkbox,
                formData.accept_terms && styles.checkboxChecked,
              ]}
            >
              {formData.accept_terms && (
                <Text style={styles.checkmark}>✓</Text>
              )}
            </View>
            <Text style={styles.termsText}>
              I accept the <Text style={styles.termsEmphasis}>Terms and Conditions</Text>
            </Text>
          </TouchableOpacity>
          {renderError("accept_terms")}

          {requestError ? (
            <Text accessibilityRole="alert" style={styles.requestError}>
              {requestError}
            </Text>
          ) : null}

          <TouchableOpacity
            style={[styles.primaryButton, loading && styles.buttonDisabled]}
            onPress={handleRegister}
            disabled={loading}
            accessibilityRole="button"
          >
            {loading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.primaryButtonText}>Create Account</Text>
            )}
          </TouchableOpacity>

          <View style={styles.footerLink}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <TouchableOpacity onPress={() => router.push("/(auth)/login")}>
              <Text style={styles.linkText}>Log in</Text>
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
    marginBottom: 32,
  },
  brandLogo: { marginBottom: 20 },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.textDark,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: colors.textMuted,
  },
  form: {
    width: "100%",
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textDark,
    marginBottom: 8,
  },
  input: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
    fontSize: 16,
    color: colors.textDark,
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
  accountTypeContainer: {
    flexDirection: "row",
    gap: 12,
  },
  accountTypeButton: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 8,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  accountTypeButtonSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  accountTypeText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "600",
  },
  accountTypeTextSelected: {
    color: colors.primary,
  },
  termsContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  checkbox: {
    width: 24,
    height: 24,
    marginRight: 12,
    borderWidth: 2,
    borderColor: colors.textLight,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkmark: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "700",
  },
  termsText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 14,
  },
  termsEmphasis: {
    color: colors.primary,
    fontWeight: "600",
  },
  requestError: {
    marginTop: 14,
    color: colors.error,
    fontSize: 14,
    textAlign: "center",
  },
  primaryButton: {
    minHeight: 54,
    marginTop: 24,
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
    marginTop: 24,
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
