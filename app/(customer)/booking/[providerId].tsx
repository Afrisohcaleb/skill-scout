import { useAppTheme } from "../../../src/theme/AppTheme";
import type { AppColors } from "../../../src/theme/AppTheme";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  getCurrentAccountRoles,
  hasProviderAdminAccess,
} from "../../../src/services/accountRoles";
import type { ApprovedProviderProfile } from "../../../src/services/customerDiscovery";
import { getApprovedProviderProfile } from "../../../src/services/customerDiscovery";
import { createBooking } from "../../../src/services/bookings";
import { supabase } from "../../../src/services/supabase";
import { BrandName } from "../../../src/components/BrandName";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export default function CreateBookingScreen() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const { providerId } = useLocalSearchParams<{ providerId: string }>();
  const [userId, setUserId] = useState("");
  const [provider, setProvider] = useState<ApprovedProviderProfile | null>(null);
  const [service, setService] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [notes, setNotes] = useState("");
  const [images, setImages] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [summaryVisible, setSummaryVisible] = useState(false);
  const [fieldError, setFieldError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) {
          throw error;
        }
        const user = data.session?.user;
        if (!user) {
          router.replace("/(auth)/login");
          return;
        }
        if (await hasProviderAdminAccess()) {
          router.replace("/(admin)");
          return;
        }
        if (!(await getCurrentAccountRoles()).includes("customer")) {
          setRequestError("Customer booking access is not available for this account.");
          return;
        }
        if (typeof providerId !== "string" || !providerId) {
          setRequestError("The selected provider could not be found.");
          return;
        }
        const profile = await getApprovedProviderProfile(providerId);
        if (active) {
          setUserId(user.id);
          setProvider(profile);
          if (!profile) {
            setRequestError("This provider is not currently accepting bookings.");
          }
        }
      } catch {
        if (active) {
          setRequestError("We couldn't load the booking form. Please try again.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void initialize();
    return () => {
      active = false;
    };
  }, [providerId]);

  const validate = (): boolean => {
    if (!provider) {
      setFieldError("Select an available provider.");
      return false;
    }
    if (service.trim().length < 2 || service.trim().length > 120) {
      setFieldError("Enter the service you need (2 to 120 characters).");
      return false;
    }
    if (description.trim().length < 10 || description.trim().length > 4000) {
      setFieldError("Describe the job in 10 to 4000 characters.");
      return false;
    }
    if (location.trim().length < 3 || location.trim().length > 500) {
      setFieldError("Enter a service location (up to 500 characters).");
      return false;
    }
    if (!DATE_PATTERN.test(date) || !TIME_PATTERN.test(time)) {
      setFieldError("Use a date like YYYY-MM-DD and time like HH:MM (24-hour).");
      return false;
    }
    const requestedAt = new Date(`${date}T${time}:00`);
    if (
      Number.isNaN(requestedAt.getTime()) ||
      requestedAt <= new Date() ||
      requestedAt.toISOString().slice(0, 10) !== date
    ) {
      setFieldError("Choose a valid future date and time.");
      return false;
    }
    if (notes.trim().length > 2000) {
      setFieldError("Additional notes must be 2000 characters or fewer.");
      return false;
    }
    if (images.length > 5) {
      setFieldError("Choose no more than five job images.");
      return false;
    }
    setFieldError("");
    return true;
  };

  const chooseImages = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setRequestError("Allow photo library access to attach job images.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      selectionLimit: 5,
      quality: 0.8,
    });
    if (result.canceled) {
      return;
    }
    if (result.assets.length > 5) {
      setRequestError("Choose no more than five job images.");
      return;
    }
    setImages(result.assets);
    setRequestError("");
  };

  const summaryLocation = useMemo(() => location.trim(), [location]);

  const sendRequest = async () => {
    if (!provider || !userId || submitting) {
      return;
    }
    setSubmitting(true);
    setRequestError("");
    try {
      const bookingId = await createBooking(
        {
          providerProfileId: provider.id,
          serviceRequired: service,
          jobDescription: description,
          customerLocation: location,
          preferredDate: date,
          preferredTime: time,
          additionalNotes: notes,
          images,
        },
        userId
      );
      Alert.alert(
        "Request sent",
        "Your booking request has been sent to the provider.",
        [
          {
            text: "View booking",
            onPress: () =>
              router.replace({
                pathname: "/(customer)/booking/details/[id]",
                params: { id: bookingId },
              }),
          },
        ]
      );
    } catch (error) {
      const message =
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        typeof error.message === "string"
          ? error.message
          : "Your request could not be sent. Please try again.";
      setRequestError(message);
      setSummaryVisible(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.muted}>Loading booking form...</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity style={styles.back} onPress={() => router.back()}>
          <Text style={styles.backText}>‹  Provider profile</Text>
        </TouchableOpacity>
        <BrandName />
        <Text style={styles.title}>Request a booking</Text>
        {provider ? (
          <View style={styles.providerCard}>
            <Text style={styles.label}>Selected professional</Text>
            <Text style={styles.providerName}>{provider.full_name}</Text>
            <Text style={styles.muted}>
              {provider.professional_title ||
                provider.primary_profession ||
                "Approved service provider"}
            </Text>
          </View>
        ) : null}

        <Text style={styles.label}>Service required *</Text>
        <TextInput
          style={styles.input}
          value={service}
          onChangeText={setService}
          placeholder="e.g. Repair a leaking kitchen tap"
          maxLength={120}
        />
        <Text style={styles.label}>Describe the job *</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={description}
          onChangeText={setDescription}
          placeholder="Describe the work, materials, and any relevant details"
          multiline
          maxLength={4000}
          textAlignVertical="top"
        />
        <Text style={styles.label}>Service location *</Text>
        <TextInput
          style={styles.input}
          value={location}
          onChangeText={setLocation}
          placeholder="Neighborhood, city, region"
          autoCapitalize="words"
          maxLength={500}
        />
        <View style={styles.row}>
          <View style={styles.half}>
            <Text style={styles.label}>Preferred date *</Text>
            <TextInput
              style={styles.input}
              value={date}
              onChangeText={setDate}
              placeholder="YYYY-MM-DD"
              keyboardType="numbers-and-punctuation"
              maxLength={10}
            />
          </View>
          <View style={styles.half}>
            <Text style={styles.label}>Preferred time *</Text>
            <TextInput
              style={styles.input}
              value={time}
              onChangeText={setTime}
              placeholder="HH:MM"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
            />
          </View>
        </View>
        <Text style={styles.helper}>Use local time in 24-hour format.</Text>
        <Text style={styles.label}>Additional notes (optional)</Text>
        <TextInput
          style={[styles.input, styles.multilineSmall]}
          value={notes}
          onChangeText={setNotes}
          placeholder="Anything else the professional should know?"
          multiline
          maxLength={2000}
          textAlignVertical="top"
        />

        <Text style={styles.label}>Job images (optional, up to 5)</Text>
        <TouchableOpacity style={styles.attachButton} onPress={() => void chooseImages()}>
          <Text style={styles.attachText}>
            {images.length ? `Choose images (${images.length})` : "Add job images"}
          </Text>
        </TouchableOpacity>
        {images.length ? (
          <ScrollView horizontal contentContainerStyle={styles.imageRow}>
            {images.map((image) => (
              <Image key={image.uri} source={{ uri: image.uri }} style={styles.preview} />
            ))}
          </ScrollView>
        ) : null}
        <Text style={styles.helper}>
          Images are stored privately and shared only with you and the selected provider.
        </Text>

        {fieldError || requestError ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {fieldError || requestError}
          </Text>
        ) : null}

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => {
            if (validate()) {
              setSummaryVisible(true);
            }
          }}
        >
          <Text style={styles.primaryButtonText}>Review booking</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal
        visible={summaryVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSummaryVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView>
              <Text style={styles.modalTitle}>Review your request</Text>
              <Summary label="Professional" value={provider?.full_name || ""} />
              <Summary label="Service" value={service} />
              <Summary label="Job details" value={description} />
              <Summary label="Location" value={summaryLocation} />
              <Summary label="Preferred date" value={date} />
              <Summary label="Preferred time" value={time} />
              {notes.trim() ? <Summary label="Notes" value={notes} /> : null}
              <Summary
                label="Job images"
                value={images.length ? `${images.length} image(s)` : "None"}
              />
              <Text style={styles.helper}>
                Sending this request does not confirm the appointment. The provider must accept it.
              </Text>
              {requestError ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {requestError}
                </Text>
              ) : null}
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={() => void sendRequest()}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.primaryButtonText}>Send booking request</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={() => setSummaryVisible(false)}
                disabled={submitting}
              >
                <Text style={styles.secondaryText}>Edit details</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 36 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12, backgroundColor: colors.background },
  back: { marginBottom: 16 },
  backText: { color: colors.primaryDark, fontSize: 14, fontWeight: "700" },
  title: { color: colors.textDark, fontSize: 25, fontWeight: "700", marginTop: 5, marginBottom: 18 },
  providerCard: { padding: 15, marginBottom: 18, borderRadius: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  providerName: { color: colors.textDark, fontSize: 16, fontWeight: "700", marginTop: 3 },
  label: { color: colors.textMedium, fontSize: 13, fontWeight: "600", marginBottom: 7, marginTop: 12 },
  input: { minHeight: 46, paddingHorizontal: 12, paddingVertical: 11, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.white, color: colors.textDark, fontSize: 14 },
  multiline: { minHeight: 105 },
  multilineSmall: { minHeight: 76 },
  row: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
  helper: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  attachButton: { height: 45, alignItems: "center", justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primaryTint },
  attachText: { color: colors.primaryDark, fontSize: 14, fontWeight: "700" },
  imageRow: { gap: 9, paddingVertical: 10 },
  preview: { width: 78, height: 78, borderRadius: 9, backgroundColor: colors.border },
  error: { color: colors.errorDark, fontSize: 13, marginTop: 12 },
  primaryButton: { height: 50, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.primary, marginTop: 20 },
  primaryButtonText: { color: colors.white, fontSize: 15, fontWeight: "700" },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(17, 24, 39, 0.45)" },
  modalCard: { maxHeight: "88%", padding: 22, paddingBottom: 30, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.white },
  modalTitle: { color: colors.textDark, fontSize: 21, fontWeight: "700", marginBottom: 10 },
  summaryRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.surfaceMuted },
  summaryLabel: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  summaryValue: { color: colors.textDark, fontSize: 14, lineHeight: 20, marginTop: 3 },
  secondaryButton: { height: 45, alignItems: "center", justifyContent: "center", marginTop: 9, borderRadius: 10, backgroundColor: colors.surfaceMuted },
  secondaryText: { color: colors.textMedium, fontSize: 14, fontWeight: "700" },
});
