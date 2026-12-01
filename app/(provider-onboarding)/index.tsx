import { useAppTheme } from "../../src/theme/AppTheme";
import type { AppColors } from "../../src/theme/AppTheme";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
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
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { BrandName } from "../../src/components/BrandName";
import type { User } from "@supabase/supabase-js";
import {
  getInitialProviderDraft,
  initializeProviderApplication,
  loadProviderDraft,
  providerErrorMessage,
  PROVIDER_CATEGORIES,
  saveProviderApplicationDraft,
  submitProviderApplication,
  uploadProviderImage,
} from "../../src/services/providerOnboarding";
import type {
  ProviderApplication,
  ProviderDraft,
  PortfolioDraft,
} from "../../src/services/providerOnboarding";
import {
  getActiveAccountMode,
  getCurrentAccountRoles,
} from "../../src/services/accountRoles";
import { supabase } from "../../src/services/supabase";

const STEP_TITLES = [
  "Personal information",
  "Professional details",
  "Service categories",
  "Service location",
  "Pricing",
  "Portfolio",
  "Review and submit",
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9\s().-]+$/;

export default function ProviderOnboardingScreen() {
  const { colors, isDark } = useAppTheme();
  const styles = createStyles(colors);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProviderApplication | null>(null);
  const [draft, setDraft] = useState<ProviderDraft | null>(null);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [acceptedReview, setAcceptedReview] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState("");

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) {
          throw error;
        }
        const currentUser = data.session?.user;
        if (!currentUser) {
          router.replace("/(auth)/login");
          return;
        }
        const roles = await getCurrentAccountRoles();
        if (!roles.includes("provider")) {
          setRequestError(
            "Provider access is not enabled for this account. Start provider onboarding from your customer profile."
          );
          return;
        }
        if ((await getActiveAccountMode(currentUser.id, roles)) !== "provider") {
          router.replace("/(customer)/home");
          return;
        }

        const result = await initializeProviderApplication(currentUser);
        const loadedDraft = result.profile
          ? await loadProviderDraft(result.id, result.profile)
          : getInitialProviderDraft(currentUser);
        if (active) {
          setUser(currentUser);
          setProfile(result.profile);
          setDraft(loadedDraft);
        }
      } catch (error) {
        if (active) {
          setRequestError(providerErrorMessage(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    void initialize();
    return () => {
      active = false;
    };
  }, []);

  const updateDraft = <K extends keyof ProviderDraft>(
    key: K,
    value: ProviderDraft[K]
  ) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    setErrors((current) => ({ ...current, [key]: "" }));
    setRequestError("");
  };

  const validateStep = (currentStep: number): boolean => {
    if (!draft) {
      return false;
    }

    const nextErrors: Record<string, string> = {};
    if (currentStep === 0) {
      if (!draft.full_name.trim()) {
        nextErrors.full_name = "Full name is required.";
      }
      if (!draft.phone_number.trim()) {
        nextErrors.phone_number = "Phone number is required.";
      } else {
        const digits = draft.phone_number.replace(/\D/g, "");
        if (!PHONE_PATTERN.test(draft.phone_number) || digits.length < 7 || digits.length > 15) {
          nextErrors.phone_number = "Enter a valid phone number.";
        }
      }
      if (!draft.email.trim() || !EMAIL_PATTERN.test(draft.email.trim())) {
        nextErrors.email = "Enter a valid email address.";
      }
    }
    if (currentStep === 1) {
      if (!draft.professional_title.trim()) {
        nextErrors.professional_title = "Professional title is required.";
      }
      if (!draft.primary_profession.trim()) {
        nextErrors.primary_profession = "Primary profession is required.";
      }
      if (
        !draft.years_experience.trim() ||
        !/^\d+$/.test(draft.years_experience) ||
        Number(draft.years_experience) > 80
      ) {
        nextErrors.years_experience = "Enter a number of years from 0 to 80.";
      }
      if (!draft.biography.trim()) {
        nextErrors.biography = "Tell customers about your professional experience.";
      }
    }
    if (currentStep === 2) {
      if (draft.categories.length === 0) {
        nextErrors.categories = "Select at least one service category.";
      }
      if (
        draft.categories.includes("Other") &&
        !draft.primary_profession.trim()
      ) {
        nextErrors.primary_profession = "Specify your profession for Other.";
      }
    }
    if (currentStep === 3) {
      if (!draft.region.trim()) {
        nextErrors.region = "Region is required.";
      }
      if (!draft.city.trim()) {
        nextErrors.city = "City is required.";
      }
      if (!draft.neighborhood.trim()) {
        nextErrors.neighborhood = "Neighborhood is required.";
      }
      if (
        !draft.service_radius_km.trim() &&
        !draft.service_areas.trim()
      ) {
        nextErrors.service_areas =
          "Enter a service radius or at least one additional service area.";
      }
      if (
        draft.service_radius_km.trim() &&
        (!/^\d+$/.test(draft.service_radius_km) ||
          Number(draft.service_radius_km) < 1 ||
          Number(draft.service_radius_km) > 500)
      ) {
        nextErrors.service_radius_km =
          "Enter a service radius between 1 and 500 km.";
      }
    }
    if (currentStep === 4) {
      if (
        draft.pricing_type !== "negotiable" &&
        (!draft.starting_price.trim() ||
          !/^\d+(\.\d{1,2})?$/.test(draft.starting_price) ||
          Number(draft.starting_price) < 0)
      ) {
        nextErrors.starting_price = "Enter a valid starting price.";
      }
      if (!/^[A-Za-z]{3}$/.test(draft.currency.trim())) {
        nextErrors.currency = "Currency must be a 3-letter code (for example XAF).";
      }
    }
    if (currentStep === 6 && !acceptedReview) {
      nextErrors.review = "Confirm that your information is accurate.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const goNext = async () => {
    if (!draft || savingDraft || !validateStep(step)) {
      return;
    }
    setSavingDraft(true);
    setRequestError("");
    try {
      const savedStatus = await saveProviderApplicationDraft(draft);
      setProfile((current) =>
        current ? { ...current, verification_status: savedStatus } : current
      );
      setStep((current) => Math.min(current + 1, STEP_TITLES.length - 1));
    } catch (error) {
      setRequestError(providerErrorMessage(error));
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePickImage = async (target: "profile" | "portfolio") => {
    if (!user || uploading) {
      return;
    }
    setRequestError("");
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setRequestError("Allow photo library access to choose an image.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: target === "profile",
        aspect: target === "profile" ? [1, 1] : undefined,
        quality: 0.85,
        selectionLimit: 1,
      });
      if (result.canceled || !result.assets[0]) {
        return;
      }

      setUploading(true);
      const upload = await uploadProviderImage(user.id, result.assets[0]);
      if (target === "profile") {
        updateDraft("profile_photo_path", upload.storagePath);
        updateDraft("profile_photo_url", upload.previewUrl);
      } else {
        const item: PortfolioDraft = {
          storage_path: upload.storagePath,
          description: "",
          preview_url: upload.previewUrl,
        };
        setDraft((current) =>
          current
            ? { ...current, portfolio: [...current.portfolio, item] }
            : current
        );
      }
    } catch (error) {
      setRequestError(providerErrorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!draft || submitting || !validateStep(6)) {
      return;
    }
    setSubmitting(true);
    setRequestError("");
    try {
      await submitProviderApplication(draft);
      router.replace("/(provider-onboarding)/submitted");
    } catch (error) {
      setRequestError(providerErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const validationMessage = (key: string) =>
    errors[key] ? <Text style={styles.fieldError}>{errors[key]}</Text> : null;

  const renderInput = (
    label: string,
    key: keyof ProviderDraft,
    options: {
      placeholder?: string;
      multiline?: boolean;
      keyboardType?: "default" | "numeric" | "phone-pad" | "email-address";
      editable?: boolean;
    } = {}
  ) => {
    if (!draft) {
      return null;
    }
    const value = draft[key];
    if (typeof value !== "string") {
      return null;
    }
    return (
      <View style={styles.field}>
        <Text style={styles.label}>{label}</Text>
        <TextInput
          style={[
            styles.input,
            options.multiline && styles.multilineInput,
            errors[key] ? styles.inputError : null,
            options.editable === false ? styles.readonlyInput : null,
          ]}
          value={value}
          onChangeText={(text) =>
            setDraft((current) =>
              current ? { ...current, [key]: text } : current
            )
          }
          placeholder={options.placeholder}
          multiline={options.multiline}
          keyboardType={options.keyboardType ?? "default"}
          autoCapitalize={key === "email" ? "none" : "sentences"}
          editable={options.editable !== false}
          textAlignVertical={options.multiline ? "top" : "center"}
          accessibilityLabel={label}
        />
        {validationMessage(key)}
      </View>
    );
  };

  const review = useMemo(() => {
    if (!draft) {
      return [];
    }
    return [
      ["Name", draft.full_name],
      ["Email", draft.email],
      ["Phone", draft.phone_number],
      ["Professional title", draft.professional_title],
      ["Profession", draft.primary_profession],
      ["Experience", draft.years_experience ? `${draft.years_experience} years` : "Not specified"],
      ["Categories", draft.categories.join(", ")],
      ["Location", [draft.neighborhood, draft.city, draft.region, draft.country].filter(Boolean).join(", ")],
      ["Additional service areas", draft.service_areas || "None"],
      ["Pricing", draft.pricing_type === "negotiable" ? "Negotiable" : `${draft.currency} ${draft.starting_price} (${draft.pricing_type})`],
      ["Portfolio images", String(draft.portfolio.length)],
    ];
  }, [draft]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={styles.muted}>Loading your provider profile...</Text>
      </View>
    );
  }

  if (!draft || !user) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Provider access required</Text>
        <Text style={styles.muted}>
          {requestError || "Sign in with a provider account authorized by Skill Scout."}
        </Text>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.replace("/(auth)/login")}
        >
          <Text style={styles.primaryButtonText}>Go to login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <BrandName />
          {profile?.verification_status &&
          profile.verification_status !== "incomplete" ? (
            <TouchableOpacity
              onPress={() => router.push("/(provider-onboarding)/submitted")}
            >
              <Text style={styles.link}>View status</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <Text style={styles.title}>Professional profile</Text>
        <Text style={styles.subtitle}>
          Build your profile so customers can understand your services. Your
          residential address and verification feedback stay private.
        </Text>

        <View style={styles.progressHeader}>
          <Text style={styles.stepCount}>
            Step {step + 1} of {STEP_TITLES.length}
          </Text>
          <Text style={styles.stepTitle}>{STEP_TITLES[step]}</Text>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${((step + 1) / STEP_TITLES.length) * 100}%` },
              ]}
            />
          </View>
        </View>

        <View style={styles.card}>
          {step === 0 ? (
            <>
              <View style={styles.photoRow}>
                {draft.profile_photo_url ? (
                  <Image
                    source={{ uri: draft.profile_photo_url }}
                    style={styles.profilePhoto}
                  />
                ) : (
                  <View style={styles.photoPlaceholder}>
                    <Text style={styles.photoPlaceholderText}>Photo</Text>
                  </View>
                )}
                <View style={styles.photoCopy}>
                  <Text style={styles.label}>Profile photograph</Text>
                  <Text style={styles.muted}>Optional · JPEG, PNG or WebP · max 10 MB</Text>
                  <TouchableOpacity
                    style={styles.outlineButton}
                    onPress={() => void handlePickImage("profile")}
                    disabled={uploading}
                  >
                    <Text style={styles.outlineButtonText}>
                      {uploading ? "Uploading..." : "Choose photo"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
              {renderInput("Full name", "full_name")}
              {renderInput("Phone number", "phone_number", {
                placeholder: "+237...",
                keyboardType: "phone-pad",
              })}
              {renderInput("Email address", "email", {
                keyboardType: "email-address",
                editable: false,
              })}
              <Text style={styles.helper}>
                Contact details are used for your account and will not be shown
                in the public provider directory.
              </Text>
            </>
          ) : null}

          {step === 1 ? (
            <>
              {renderInput("Professional title", "professional_title", {
                placeholder: "e.g. Licensed residential electrician",
              })}
              {renderInput("Primary profession", "primary_profession", {
                placeholder: "e.g. Electrician",
              })}
              {renderInput("Years of experience", "years_experience", {
                placeholder: "e.g. 5",
                keyboardType: "numeric",
              })}
              {renderInput("Professional biography", "biography", {
                placeholder: "Describe your experience and the work you do.",
                multiline: true,
              })}
              {renderInput("Qualifications or certifications (optional)", "qualifications", {
                placeholder: "List relevant qualifications",
                multiline: true,
              })}
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Text style={styles.label}>Select all services you provide</Text>
              <View style={styles.categoryGrid}>
                {PROVIDER_CATEGORIES.map((category) => {
                  const selected = draft.categories.includes(category);
                  return (
                    <TouchableOpacity
                      key={category}
                      style={[
                        styles.categoryChip,
                        selected && styles.categoryChipSelected,
                      ]}
                      onPress={() => {
                        const categories = selected
                          ? draft.categories.filter((item) => item !== category)
                          : [...draft.categories, category];
                        updateDraft("categories", categories);
                      }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                    >
                      <Text
                        style={[
                          styles.categoryText,
                          selected && styles.categoryTextSelected,
                        ]}
                      >
                        {selected ? "✓  " : "+  "}
                        {category}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {validationMessage("categories")}
              {draft.categories.includes("Other")
                ? renderInput("Specify your profession", "primary_profession")
                : null}
            </>
          ) : null}

          {step === 3 ? (
            <>
              <Text style={styles.helper}>
                Add the areas where you work, not your home address. Neighborhood
                is collected privately and is not included in public listings.
              </Text>
              {renderInput("Country", "country", { editable: false })}
              {renderInput("Region", "region")}
              {renderInput("City", "city")}
              {renderInput("Neighborhood (private)", "neighborhood")}
              {renderInput("Service radius in km (optional)", "service_radius_km", {
                placeholder: "e.g. 20",
                keyboardType: "numeric",
              })}
              {renderInput("Other areas served (comma separated)", "service_areas", {
                placeholder: "e.g. Buea, Limbe",
                multiline: true,
              })}
            </>
          ) : null}

          {step === 4 ? (
            <>
              <Text style={styles.label}>Pricing type</Text>
              <View style={styles.choiceRow}>
                {(["fixed", "hourly", "negotiable"] as const).map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.choiceButton,
                      draft.pricing_type === type && styles.choiceButtonSelected,
                    ]}
                    onPress={() => updateDraft("pricing_type", type)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: draft.pricing_type === type }}
                  >
                    <Text
                      style={[
                        styles.choiceText,
                        draft.pricing_type === type && styles.choiceTextSelected,
                      ]}
                    >
                      {type[0].toUpperCase() + type.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {draft.pricing_type !== "negotiable"
                ? renderInput("Starting price", "starting_price", {
                    placeholder: "0",
                    keyboardType: "numeric",
                  })
                : null}
              {renderInput("Currency", "currency")}
              <Text style={styles.helper}>
                These are indicative prices only. You and the customer can agree
                on the final cost based on the work required. XAF is the default.
              </Text>
            </>
          ) : null}

          {step === 5 ? (
            <>
              <Text style={styles.helper}>
                Add examples of previous work. Files are stored privately and
                are not public until your profile has been approved.
              </Text>
              <TouchableOpacity
                style={styles.outlineButton}
                onPress={() => void handlePickImage("portfolio")}
                disabled={uploading}
              >
                <Text style={styles.outlineButtonText}>
                  {uploading ? "Uploading..." : "Add work photograph"}
                </Text>
              </TouchableOpacity>
              {draft.portfolio.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.muted}>
                    No portfolio images yet. You can continue without them.
                  </Text>
                </View>
              ) : (
                draft.portfolio.map((item, index) => (
                  <View key={item.storage_path} style={styles.portfolioItem}>
                    <Image
                      source={{ uri: item.preview_url }}
                      style={styles.portfolioImage}
                    />
                    <View style={styles.portfolioDetails}>
                      <Text style={styles.label}>Work image {index + 1}</Text>
                      <TextInput
                        style={styles.input}
                        value={item.description}
                        onChangeText={(description) =>
                          setDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  portfolio: current.portfolio.map((entry) =>
                                    entry.storage_path === item.storage_path
                                      ? { ...entry, description }
                                      : entry
                                  ),
                                }
                              : current
                          )
                        }
                        placeholder="Optional description"
                        accessibilityLabel={`Description for work image ${index + 1}`}
                      />
                      <TouchableOpacity
                        onPress={() =>
                          setDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  portfolio: current.portfolio.filter(
                                    (entry) =>
                                      entry.storage_path !== item.storage_path
                                  ),
                                }
                              : current
                          )
                        }
                      >
                        <Text style={styles.removeText}>Remove image</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </>
          ) : null}

          {step === 6 ? (
            <>
              {review.map(([label, value]) => (
                <View key={label} style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>{label}</Text>
                  <Text style={styles.reviewValue}>{value || "Not provided"}</Text>
                </View>
              ))}
              {profile?.verification_status === "rejected" &&
              profile.rejection_reason ? (
                <View style={styles.rejectionBox}>
                  <Text style={styles.rejectionTitle}>Administrator feedback</Text>
                  <Text style={styles.rejectionText}>
                    {profile.rejection_reason}
                  </Text>
                </View>
              ) : null}
              <TouchableOpacity
                style={styles.reviewCheckRow}
                onPress={() => {
                  setAcceptedReview((value) => !value);
                  setErrors((current) => ({ ...current, review: "" }));
                }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acceptedReview }}
              >
                <View
                  style={[
                    styles.checkbox,
                    acceptedReview && styles.checkboxChecked,
                  ]}
                >
                  {acceptedReview ? (
                    <Text style={styles.checkmark}>✓</Text>
                  ) : null}
                </View>
                <Text style={styles.reviewValue}>
                  I confirm this information is accurate and ready for review.
                </Text>
              </TouchableOpacity>
              {validationMessage("review")}
              <Text style={styles.helper}>
                Submitting changes your verification status to pending. Only
                authorized administrators can approve or reject your profile.
              </Text>
            </>
          ) : null}
        </View>

        {requestError ? (
          <Text accessibilityRole="alert" style={styles.requestError}>
            {requestError}
          </Text>
        ) : null}

        <View style={styles.navigation}>
          {step > 0 ? (
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => setStep((current) => current - 1)}
              disabled={submitting}
            >
              <Text style={styles.backButtonText}>Back</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => router.replace("/(provider)/dashboard")}
            >
              <Text style={styles.backButtonText}>Exit</Text>
            </TouchableOpacity>
          )}
          {step < STEP_TITLES.length - 1 ? (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => void goNext()}
              disabled={uploading || savingDraft}
            >
              {savingDraft ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.primaryButtonText}>Continue</Text>
              )}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.primaryButton,
                (submitting || uploading) && styles.disabledButton,
              ]}
              onPress={handleSubmit}
              disabled={submitting || uploading}
            >
              {submitting ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {profile?.verification_status === "rejected"
                    ? "Resubmit for verification"
                    : "Submit for verification"}
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: {
    flex: 1,
    padding: 28,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop:
      Platform.OS === "android" ? (StatusBar.currentHeight ?? 40) + 12 : 54,
    paddingBottom: 36,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  brand: { color: colors.primary, fontSize: 18, fontWeight: "700" },
  title: {
    color: colors.textDark,
    fontSize: 26,
    fontWeight: "700",
    textAlign: "center",
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 26,
  },
  progressHeader: { marginBottom: 18 },
  stepCount: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  stepTitle: {
    color: colors.textDark,
    fontSize: 19,
    fontWeight: "700",
    marginTop: 4,
    marginBottom: 12,
  },
  progressTrack: {
    height: 6,
    backgroundColor: colors.border,
    borderRadius: 4,
    overflow: "hidden",
  },
  progressFill: { height: 6, backgroundColor: colors.primary },
  card: {
    padding: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
  },
  field: { marginBottom: 17 },
  label: {
    color: colors.textDark,
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 7,
  },
  input: {
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1.3,
    borderColor: colors.border,
    borderRadius: 11,
    backgroundColor: colors.white,
    color: colors.textDark,
    fontSize: 15,
  },
  multilineInput: { minHeight: 110, textAlignVertical: "top" },
  readonlyInput: { color: colors.textMuted, backgroundColor: colors.background },
  inputError: { borderColor: colors.error },
  fieldError: {
    color: colors.error,
    fontSize: 12,
    marginTop: 5,
    lineHeight: 17,
  },
  helper: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
    marginBottom: 12,
  },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 21 },
  photoRow: { flexDirection: "row", alignItems: "center", marginBottom: 22 },
  profilePhoto: { width: 82, height: 82, borderRadius: 41 },
  photoPlaceholder: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  photoPlaceholderText: { color: colors.primary, fontWeight: "600" },
  photoCopy: { flex: 1, marginLeft: 15 },
  outlineButton: {
    alignSelf: "flex-start",
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1.3,
    borderColor: colors.primary,
    borderRadius: 10,
  },
  outlineButtonText: { color: colors.primary, fontSize: 14, fontWeight: "700" },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 9,
    marginTop: 12,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  categoryChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  categoryText: { color: colors.textMuted, fontSize: 13, fontWeight: "500" },
  categoryTextSelected: { color: colors.primary, fontWeight: "700" },
  choiceRow: { flexDirection: "row", gap: 8, marginBottom: 18 },
  choiceButton: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 6,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceButtonSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  choiceText: { color: colors.textMuted, fontSize: 13, fontWeight: "600" },
  choiceTextSelected: { color: colors.primary },
  emptyState: {
    padding: 18,
    marginTop: 16,
    borderRadius: 12,
    backgroundColor: colors.background,
    alignItems: "center",
  },
  portfolioItem: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  portfolioImage: { width: 80, height: 80, borderRadius: 10 },
  portfolioDetails: { flex: 1, gap: 8 },
  removeText: { color: colors.error, fontWeight: "600", fontSize: 13 },
  reviewRow: {
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  reviewLabel: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 3,
  },
  reviewValue: { color: colors.textDark, fontSize: 14, lineHeight: 20 },
  reviewCheckRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 18,
  },
  checkbox: {
    width: 23,
    height: 23,
    borderWidth: 2,
    borderColor: colors.textLight,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: { borderColor: colors.primary, backgroundColor: colors.primary },
  checkmark: { color: colors.white, fontWeight: "700", fontSize: 13 },
  rejectionBox: {
    padding: 13,
    marginTop: 15,
    borderRadius: 10,
    backgroundColor: colors.errorBackground,
  },
  rejectionTitle: { color: colors.error, fontSize: 14, fontWeight: "700" },
  rejectionText: { color: colors.textDark, fontSize: 14, lineHeight: 20, marginTop: 5 },
  requestError: {
    marginTop: 14,
    color: colors.error,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  navigation: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    marginTop: 20,
  },
  backButton: {
    minHeight: 52,
    minWidth: 92,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  backButtonText: { color: colors.textDark, fontSize: 15, fontWeight: "600" },
  primaryButton: {
    minHeight: 52,
    minWidth: 132,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  primaryButtonText: { color: colors.white, fontSize: 15, fontWeight: "700" },
  disabledButton: { opacity: 0.6 },
  link: { color: colors.primary, fontSize: 14, fontWeight: "600" },
});
