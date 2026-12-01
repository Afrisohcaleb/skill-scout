import { useAppTheme } from "../../src/theme/AppTheme";
import type { AppColors } from "../../src/theme/AppTheme";
import { useCallback, useEffect, useState } from "react";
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
import { router } from "expo-router";
import { BrandName } from "../../src/components/BrandName";
import { supabase } from "../../src/services/supabase";

type AdminSection = "overview" | "applications" | "users";

interface DashboardOverview {
  total_users: number;
  total_customers: number;
  total_providers: number;
  pending_providers: number;
  approved_providers: number;
  rejected_providers: number;
}

interface ProviderApplication {
  id: string;
  user_id: string;
  full_name: string | null;
  email: string | null;
  phone_number: string | null;
  profile_photo_path: string | null;
  professional_title: string | null;
  primary_profession: string | null;
  years_experience: number | null;
  biography: string | null;
  qualifications: string | null;
  country: string;
  region: string | null;
  city: string | null;
  service_radius_km: number | null;
  pricing_type: string | null;
  starting_price: number | null;
  currency: string;
  verification_status: string;
  submitted_at: string | null;
}

interface PortfolioImage {
  id: string;
  description: string | null;
  url: string | null;
}

interface UserRecord {
  id: string;
  email: string | null;
  full_name: string | null;
  created_at: string;
  banned_until: string | null;
  roles: string[];
}

const EMPTY_OVERVIEW: DashboardOverview = {
  total_users: 0,
  total_customers: 0,
  total_providers: 0,
  pending_providers: 0,
  approved_providers: 0,
  rejected_providers: 0,
};

function isSuspended(user: UserRecord): boolean {
  return Boolean(user.banned_until && new Date(user.banned_until) > new Date());
}

async function getUserListErrorMessage(error: unknown): Promise<string> {
  if (typeof error !== "object" || error === null) {
    return "User accounts could not be loaded. Please try again.";
  }

  const details = error as {
    context?: unknown;
    message?: unknown;
    name?: unknown;
  };
  const response =
    typeof Response !== "undefined" && details.context instanceof Response
      ? details.context
      : null;

  if (response?.status === 404) {
    return "The admin-user-management Edge Function is not deployed to this Supabase project. Deploy it, then retry.";
  }
  if (response?.status === 401) {
    return "Your admin session is no longer valid. Sign out and sign in again.";
  }
  if (response?.status === 403) {
    return "Supabase did not recognize this account as an administrator. Confirm it is listed in provider_admins, then sign in again.";
  }
  if (
    typeof details.name === "string" &&
    details.name.toLowerCase().includes("fetch")
  ) {
    return "Could not reach the admin-user-management Edge Function. Check the project connection and confirm the function is deployed.";
  }

  if (response) {
    try {
      const body: unknown = await response.clone().json();
      if (
        typeof body === "object" &&
        body !== null &&
        "error" in body &&
        typeof body.error === "string"
      ) {
        return body.error;
      }
    } catch {
      return `The admin user request failed (HTTP ${response.status}).`;
    }
    return `The admin user request failed (HTTP ${response.status}).`;
  }

  return "User accounts could not be loaded. Please try again.";
}

export default function AdminDashboardScreen() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [section, setSection] = useState<AdminSection>("overview");
  const [overview, setOverview] = useState(EMPTY_OVERVIEW);
  const [applications, setApplications] = useState<ProviderApplication[]>([]);
  const [selectedApplication, setSelectedApplication] =
    useState<ProviderApplication | null>(null);
  const [applicationCategories, setApplicationCategories] = useState<string[]>([]);
  const [applicationAreas, setApplicationAreas] = useState<string[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioImage[]>([]);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [userPage, setUserPage] = useState(1);
  const [usersHaveMore, setUsersHaveMore] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [requestError, setRequestError] = useState("");

  const verifyAdmin = useCallback(async () => {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();
    if (sessionError) {
      throw sessionError;
    }
    if (!sessionData.session?.user) {
      router.replace("/(auth)/login");
      return false;
    }
    const { data: authorized, error } = await supabase.rpc("is_provider_admin");
    if (error) {
      throw error;
    }
    if (!authorized) {
      router.replace("/(customer)/home");
      return false;
    }
    return true;
  }, []);

  const loadDashboard = useCallback(async () => {
    setRequestError("");
    try {
      if (!(await verifyAdmin())) {
        return;
      }
      const [
        { data: totals, error: totalsError },
        { data: pending, error: applicationsError },
      ] = await Promise.all([
        supabase.rpc("admin_dashboard_overview"),
        supabase
          .from("provider_profiles")
          .select(
            "id, user_id, full_name, email, phone_number, profile_photo_path, professional_title, primary_profession, years_experience, biography, qualifications, country, region, city, service_radius_km, pricing_type, starting_price, currency, verification_status, submitted_at"
          )
          .eq("verification_status", "pending")
          .order("submitted_at", { ascending: true })
          .limit(100),
      ]);
      if (totalsError) {
        throw totalsError;
      }
      if (applicationsError) {
        throw applicationsError;
      }
      setOverview((totals as DashboardOverview | null) ?? EMPTY_OVERVIEW);
      setApplications((pending ?? []) as ProviderApplication[]);
    } catch {
      setRequestError("Admin data could not be loaded. Please retry.");
    } finally {
      setLoading(false);
    }
  }, [verifyAdmin]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const loadUsers = async (query = userSearch, page = 1) => {
    setUsersLoading(true);
    setRequestError("");
    try {
      const { data, error } = await supabase.functions.invoke(
        "admin-user-management",
        { body: { action: "list_users", query, page } }
      );
      if (error) {
        throw error;
      }
      setUsers((data?.users ?? []) as UserRecord[]);
      setUsersHaveMore(data?.hasMore === true);
      setUserPage(page);
    } catch (error) {
      setRequestError(await getUserListErrorMessage(error));
    } finally {
      setUsersLoading(false);
    }
  };

  const openApplication = async (application: ProviderApplication) => {
    setSelectedApplication(application);
    setDetailsLoading(true);
    setApplicationCategories([]);
    setApplicationAreas([]);
    setPortfolio([]);
    setProfilePhotoUrl(null);
    try {
      const [
        { data: categoryRows, error: categoryError },
        { data: areas, error: areasError },
        { data: images, error: portfolioError },
      ] = await Promise.all([
        supabase
          .from("provider_categories")
          .select("category_id")
          .eq("provider_id", application.id),
        supabase
          .from("provider_service_areas")
          .select("country, region, city, area_label")
          .eq("provider_id", application.id),
        supabase
          .from("provider_portfolio")
          .select("id, storage_path, description")
          .eq("provider_id", application.id),
      ]);
      if (categoryError) {
        throw categoryError;
      }
      if (areasError) {
        throw areasError;
      }
      if (portfolioError) {
        throw portfolioError;
      }

      const categoryIds = (categoryRows ?? []).map((item) => item.category_id);
      if (categoryIds.length) {
        const { data: categoryNames, error: namesError } = await supabase
          .from("service_categories")
          .select("id, name")
          .in("id", categoryIds);
        if (namesError) {
          throw namesError;
        }
        setApplicationCategories((categoryNames ?? []).map((item) => item.name));
      }
      setApplicationAreas(
        (areas ?? []).map((area) =>
          [area.area_label, area.city, area.region, area.country]
            .filter(Boolean)
            .join(", ")
        )
      );
      if (application.profile_photo_path) {
        const { data: photo, error: photoError } = await supabase.storage
          .from("provider-portfolio")
          .createSignedUrl(application.profile_photo_path, 60 * 60);
        if (!photoError) {
          setProfilePhotoUrl(photo.signedUrl);
        }
      }
      setPortfolio(
        await Promise.all(
          (images ?? []).map(async (image) => {
            const { data, error } = await supabase.storage
              .from("provider-portfolio")
              .createSignedUrl(image.storage_path, 60 * 60);
            return {
              id: image.id,
              description: image.description,
              url: error ? null : data.signedUrl,
            };
          })
        )
      );
    } catch {
      setRequestError("Application details could not be loaded.");
    } finally {
      setDetailsLoading(false);
    }
  };

  const reviewApplication = async (
    decision: "approved" | "rejected",
    reason?: string
  ) => {
    if (!selectedApplication) {
      return;
    }
    if (decision === "rejected" && !reason?.trim()) {
      setRequestError("A rejection reason is required.");
      return;
    }
    setRequestError("");
    try {
      const { error } = await supabase.rpc("admin_review_provider", {
        p_provider_id: selectedApplication.id,
        p_decision: decision,
        p_reason: decision === "rejected" ? reason?.trim() : null,
      });
      if (error) {
        throw error;
      }
      setSelectedApplication(null);
      setRejecting(false);
      setRejectionReason("");
      await loadDashboard();
      Alert.alert(
        decision === "approved" ? "Provider approved" : "Application rejected",
        decision === "approved"
          ? "This provider is now eligible for customer discovery."
          : "The provider can correct the application and resubmit it."
      );
    } catch {
      setRequestError("The provider review could not be saved.");
    }
  };

  const updateUserStatus = async (user: UserRecord) => {
    const status = isSuspended(user) ? "active" : "suspended";
    try {
      const { data, error } = await supabase.functions.invoke(
        "admin-user-management",
        {
          body: {
            action: "update_user_status",
            userId: user.id,
            status,
          },
        }
      );
      if (error || data?.error) {
        throw error ?? new Error(data.error);
      }
      await loadUsers(userSearch, userPage);
    } catch {
      setRequestError("Account status could not be updated.");
    }
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setRequestError("Could not sign out. Please try again.");
      return;
    }
    router.replace("/(auth)/login");
  };

  const statCards: Array<[string, number]> = [
    ["Registered users", overview.total_users],
    ["Customers", overview.total_customers],
    ["Provider accounts", overview.total_providers],
    ["Pending applications", overview.pending_providers],
    ["Approved providers", overview.approved_providers],
    ["Rejected applications", overview.rejected_providers],
  ];

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View>
            <BrandName />
            <Text style={styles.title}>Admin dashboard</Text>
          </View>
          <TouchableOpacity onPress={() => void signOut()}>
            <Text style={styles.signOut}>Sign out</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tabs}>
          {(
            [
              ["overview", "Overview"],
              ["applications", `Applications (${overview.pending_providers})`],
              ["users", "Users"],
            ] as const
          ).map(([key, label]) => (
            <TouchableOpacity
              key={key}
              style={[styles.tab, section === key && styles.tabSelected]}
              onPress={() => {
                setSection(key);
                if (key === "users" && users.length === 0) {
                  void loadUsers("", 1);
                }
              }}
            >
              <Text
                style={[
                  styles.tabText,
                  section === key && styles.tabTextSelected,
                ]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {requestError ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {requestError}
          </Text>
        ) : null}

        {loading ? (
          <ActivityIndicator style={styles.loader} color={colors.primary} size="large" />
        ) : section === "overview" ? (
          <View style={styles.statGrid}>
            {statCards.map(([label, value]) => (
              <View key={label} style={styles.statCard}>
                <Text style={styles.statValue}>{value}</Text>
                <Text style={styles.statLabel}>{label}</Text>
              </View>
            ))}
          </View>
        ) : section === "applications" ? (
          applications.length ? (
            applications.map((application) => (
              <TouchableOpacity
                key={application.id}
                style={styles.applicationCard}
                onPress={() => void openApplication(application)}
              >
                <Text style={styles.userName}>
                  {application.full_name || "Provider applicant"}
                </Text>
                <Text style={styles.cardText}>
                  {application.professional_title ||
                    application.primary_profession ||
                    "Professional details pending"}
                </Text>
                <Text style={styles.cardText}>
                  {[application.city, application.region]
                    .filter(Boolean)
                    .join(", ") || application.country}
                </Text>
                <Text style={styles.viewDetails}>View application →</Text>
              </TouchableOpacity>
            ))
          ) : (
            <Text style={styles.empty}>There are no pending applications.</Text>
          )
        ) : (
          <View>
            <View style={styles.searchRow}>
              <TextInput
                style={styles.searchInput}
                value={userSearch}
                onChangeText={setUserSearch}
                placeholder="Search name or email"
                autoCapitalize="none"
                returnKeyType="search"
                onSubmitEditing={() => void loadUsers(userSearch, 1)}
              />
              <TouchableOpacity
                style={styles.searchButton}
                onPress={() => void loadUsers(userSearch, 1)}
              >
                <Text style={styles.searchButtonText}>Search</Text>
              </TouchableOpacity>
            </View>
            {usersLoading ? (
              <ActivityIndicator color={colors.primary} style={styles.loader} />
            ) : users.length ? (
              users.map((user) => (
                <View key={user.id} style={styles.userCard}>
                  <Text style={styles.userName}>
                    {user.full_name || user.email || "Account"}
                  </Text>
                  <Text style={styles.cardText}>{user.email || "No email"}</Text>
                  <Text style={styles.cardText}>
                    Roles: {user.roles.join(", ") || "none"}
                  </Text>
                  <Text style={styles.cardText}>
                    {isSuspended(user) ? "Suspended" : "Active"}
                  </Text>
                  {!user.roles.includes("admin") ? (
                    <TouchableOpacity
                      style={styles.userAction}
                      onPress={() => void updateUserStatus(user)}
                    >
                      <Text style={styles.userActionText}>
                        {isSuspended(user) ? "Reactivate account" : "Suspend account"}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))
            ) : (
              <Text style={styles.empty}>
                {userSearch ? "No accounts matched that search." : "No users found."}
              </Text>
            )}
            {usersHaveMore ? (
              <TouchableOpacity
                style={styles.nextPage}
                onPress={() => void loadUsers(userSearch, userPage + 1)}
              >
                <Text style={styles.nextPageText}>Load next page</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={Boolean(selectedApplication)}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setSelectedApplication(null);
          setRejecting(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modal}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Provider application</Text>
                <TouchableOpacity
                  onPress={() => {
                    setSelectedApplication(null);
                    setRejecting(false);
                  }}
                >
                  <Text style={styles.close}>×</Text>
                </TouchableOpacity>
              </View>
              {detailsLoading ? (
                <ActivityIndicator color={colors.primary} style={styles.loader} />
              ) : selectedApplication ? (
                <>
                  {profilePhotoUrl ? (
                    <Image
                      source={{ uri: profilePhotoUrl }}
                      style={styles.profilePhoto}
                      accessibilityLabel="Provider profile photo"
                    />
                  ) : null}
                  <Text style={styles.userName}>
                    {selectedApplication.full_name || "Provider applicant"}
                  </Text>
                  <Text style={styles.cardText}>
                    {selectedApplication.email} · {selectedApplication.phone_number}
                  </Text>
                  <Text style={styles.detailHeading}>Professional details</Text>
                  <Text style={styles.cardText}>
                    {selectedApplication.professional_title} ·{" "}
                    {selectedApplication.primary_profession}
                  </Text>
                  <Text style={styles.cardText}>
                    Experience: {selectedApplication.years_experience ?? "Not specified"} years
                  </Text>
                  <Text style={styles.cardText}>
                    Biography: {selectedApplication.biography || "Not provided"}
                  </Text>
                  <Text style={styles.cardText}>
                    Qualifications: {selectedApplication.qualifications || "Not provided"}
                  </Text>
                  <Text style={styles.cardText}>
                    Categories: {applicationCategories.join(", ") || "None"}
                  </Text>
                  <Text style={styles.detailHeading}>Service areas</Text>
                  <Text style={styles.cardText}>
                    {applicationAreas.join("; ") ||
                      [
                        selectedApplication.city,
                        selectedApplication.region,
                        selectedApplication.country,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                  </Text>
                  <Text style={styles.detailHeading}>Indicative pricing</Text>
                  <Text style={styles.cardText}>
                    {selectedApplication.pricing_type === "negotiable"
                      ? "Negotiable"
                      : `${selectedApplication.currency} ${
                          selectedApplication.starting_price ?? "Not provided"
                        } (${selectedApplication.pricing_type || "not specified"})`}
                  </Text>
                  <Text style={styles.detailHeading}>Portfolio images</Text>
                  {portfolio.length ? (
                    <View style={styles.portfolioGrid}>
                      {portfolio.map((item) => (
                        <View key={item.id} style={styles.portfolioItem}>
                          {item.url ? (
                            <Image
                              source={{ uri: item.url }}
                              style={styles.portfolioImage}
                            />
                          ) : (
                            <Text style={styles.cardText}>Image unavailable</Text>
                          )}
                          {item.description ? (
                            <Text style={styles.cardText}>{item.description}</Text>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.cardText}>No portfolio images.</Text>
                  )}
                  {rejecting ? (
                    <>
                      <Text style={styles.detailHeading}>Rejection reason</Text>
                      <TextInput
                        style={styles.reasonInput}
                        value={rejectionReason}
                        onChangeText={setRejectionReason}
                        placeholder="Explain what needs to be corrected"
                        multiline
                        textAlignVertical="top"
                      />
                      <TouchableOpacity
                        style={styles.rejectButton}
                        onPress={() =>
                          void reviewApplication("rejected", rejectionReason)
                        }
                      >
                        <Text style={styles.actionText}>Confirm rejection</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <View style={styles.reviewActions}>
                      <TouchableOpacity
                        style={styles.approveButton}
                        onPress={() => void reviewApplication("approved")}
                      >
                        <Text style={styles.actionText}>Approve</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.rejectButton}
                        onPress={() => setRejecting(true)}
                      >
                        <Text style={styles.actionText}>Reject</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingTop: 54, paddingBottom: 32 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { color: colors.textDark, fontSize: 25, fontWeight: "700", marginTop: 4 },
  signOut: { color: colors.error, fontSize: 13, fontWeight: "700" },
  tabs: { flexDirection: "row", marginTop: 22, marginBottom: 18, borderBottomWidth: 1, borderColor: colors.border },
  tab: { flex: 1, alignItems: "center", paddingVertical: 11 },
  tabSelected: { borderBottomWidth: 2, borderBottomColor: colors.primary },
  tabText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  tabTextSelected: { color: colors.primaryDark },
  loader: { marginVertical: 24 },
  error: { padding: 11, marginBottom: 12, borderRadius: 9, backgroundColor: colors.errorBackground, color: colors.errorDark, fontSize: 13 },
  statGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  statCard: { width: "48%", minHeight: 103, padding: 16, marginBottom: 12, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  statValue: { color: colors.primaryDark, fontSize: 26, fontWeight: "700" },
  statLabel: { color: colors.textMuted, fontSize: 12, marginTop: 6 },
  applicationCard: { padding: 16, marginBottom: 10, borderRadius: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  userCard: { padding: 15, marginBottom: 10, borderRadius: 13, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  userName: { color: colors.textDark, fontSize: 16, fontWeight: "700", marginBottom: 5 },
  cardText: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  viewDetails: { color: colors.primaryDark, fontSize: 13, fontWeight: "700", marginTop: 9 },
  empty: { color: colors.textMuted, fontSize: 14, textAlign: "center", padding: 25 },
  searchRow: { flexDirection: "row", gap: 8, marginBottom: 14 },
  searchInput: { flex: 1, height: 46, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.white },
  searchButton: { paddingHorizontal: 14, justifyContent: "center", borderRadius: 10, backgroundColor: colors.primary },
  searchButtonText: { color: colors.white, fontWeight: "700" },
  userAction: { alignSelf: "flex-start", marginTop: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, backgroundColor: colors.errorBackground },
  userActionText: { color: colors.errorDark, fontSize: 12, fontWeight: "700" },
  nextPage: { alignItems: "center", padding: 13, borderRadius: 10, backgroundColor: colors.primaryLight },
  nextPageText: { color: colors.primaryStrong, fontWeight: "700" },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(17, 24, 39, 0.45)" },
  modal: { maxHeight: "92%", padding: 20, paddingBottom: 28, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.white },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  modalTitle: { color: colors.textDark, fontSize: 20, fontWeight: "700" },
  close: { color: colors.textMuted, fontSize: 28 },
  detailHeading: { color: colors.textDark, fontSize: 14, fontWeight: "700", marginTop: 16, marginBottom: 3 },
  portfolioGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginTop: 8 },
  profilePhoto: { width: 92, height: 92, borderRadius: 46, backgroundColor: colors.primaryLight, alignSelf: "center", marginVertical: 10 },
  portfolioItem: { width: "48%", marginBottom: 10 },
  portfolioImage: { width: "100%", aspectRatio: 1, borderRadius: 10, backgroundColor: colors.surfaceMuted },
  reviewActions: { flexDirection: "row", gap: 10, marginTop: 20, marginBottom: 10 },
  approveButton: { flex: 1, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: colors.primary },
  rejectButton: { flex: 1, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: colors.error },
  actionText: { color: colors.white, fontSize: 14, fontWeight: "700" },
  reasonInput: { minHeight: 90, padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 10, color: colors.textDark, textAlignVertical: "top" },
});
