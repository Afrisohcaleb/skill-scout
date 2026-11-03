import * as ImagePicker from "expo-image-picker";
import type { User } from "@supabase/supabase-js";
import { SERVICE_CATEGORY_NAMES } from "../constants/serviceCategories";
import { getCurrentAccountRoles } from "./accountRoles";
import { getProfileFromUser } from "./auth";
import { supabase } from "./supabase";

export const PROVIDER_CATEGORIES = SERVICE_CATEGORY_NAMES;

export interface ProviderApplication {
  id: string;
  user_id: string;
  full_name: string | null;
  phone_number: string | null;
  email: string | null;
  profile_photo_path: string | null;
  professional_title: string | null;
  primary_profession: string | null;
  years_experience: number | null;
  biography: string | null;
  qualifications: string | null;
  country: string;
  region: string | null;
  city: string | null;
  neighborhood: string | null;
  service_radius_km: number | null;
  pricing_type: "fixed" | "hourly" | "negotiable" | null;
  starting_price: number | null;
  currency: string;
  verification_status: "incomplete" | "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  submitted_at: string | null;
}

export interface PortfolioDraft {
  storage_path: string;
  description: string;
  preview_url: string;
}

export interface ProviderDraft {
  full_name: string;
  phone_number: string;
  email: string;
  profile_photo_path: string;
  profile_photo_url: string;
  professional_title: string;
  primary_profession: string;
  years_experience: string;
  biography: string;
  qualifications: string;
  categories: string[];
  country: string;
  region: string;
  city: string;
  neighborhood: string;
  service_radius_km: string;
  service_areas: string;
  pricing_type: "fixed" | "hourly" | "negotiable";
  starting_price: string;
  currency: string;
  portfolio: PortfolioDraft[];
}

export function getInitialProviderDraft(user: User): ProviderDraft {
  const authProfile = getProfileFromUser(user);
  return {
    full_name: authProfile?.full_name ?? "",
    phone_number: authProfile?.phone_number ?? "",
    email: user.email ?? "",
    profile_photo_path: "",
    profile_photo_url: "",
    professional_title: "",
    primary_profession: "",
    years_experience: "",
    biography: "",
    qualifications: "",
    categories: [],
    country: "Cameroon",
    region: "",
    city: "",
    neighborhood: "",
    service_radius_km: "",
    service_areas: "",
    pricing_type: "negotiable",
    starting_price: "",
    currency: "XAF",
    portfolio: [],
  };
}

export async function initializeProviderApplication(
  user: User
): Promise<{ id: string; profile: ProviderApplication | null }> {
  const roles = await getCurrentAccountRoles();
  if (!roles.includes("provider")) {
    throw new Error("Request provider access before starting provider onboarding.");
  }

  const { data: id, error: initError } = await supabase.rpc(
    "ensure_provider_profile",
    {
      p_full_name:
        user.user_metadata?.full_name ??
        user.user_metadata?.name ??
        "",
      p_email: user.email ?? "",
      p_phone_number: user.user_metadata?.phone_number ?? "",
    }
  );
  if (initError) {
    throw initError;
  }
  if (!id) {
    throw new Error("Provider profile could not be initialized.");
  }

  const { data: profile, error: profileError } = await supabase
    .from("provider_profiles")
    .select("*")
    .eq("id", id)
    .single();
  if (profileError) {
    throw profileError;
  }

  return { id, profile: profile as ProviderApplication };
}

async function createPreviewUrl(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from("provider-portfolio")
    .createSignedUrl(storagePath, 60 * 60);
  if (error) {
    throw error;
  }
  return data.signedUrl;
}

export async function loadProviderDraft(
  profileId: string,
  profile: ProviderApplication
): Promise<ProviderDraft> {
  const draft: ProviderDraft = {
    full_name: profile.full_name ?? "",
    phone_number: profile.phone_number ?? "",
    email: profile.email ?? "",
    profile_photo_path: profile.profile_photo_path ?? "",
    profile_photo_url: profile.profile_photo_path
      ? await createPreviewUrl(profile.profile_photo_path)
      : "",
    professional_title: profile.professional_title ?? "",
    primary_profession: profile.primary_profession ?? "",
    years_experience:
      profile.years_experience === null ? "" : String(profile.years_experience),
    biography: profile.biography ?? "",
    qualifications: profile.qualifications ?? "",
    categories: [],
    country: profile.country || "Cameroon",
    region: profile.region ?? "",
    city: profile.city ?? "",
    neighborhood: profile.neighborhood ?? "",
    service_radius_km:
      profile.service_radius_km === null
        ? ""
        : String(profile.service_radius_km),
    service_areas: "",
    pricing_type: profile.pricing_type ?? "negotiable",
    starting_price:
      profile.starting_price === null ? "" : String(profile.starting_price),
    currency: profile.currency || "XAF",
    portfolio: [],
  };

  const [
    { data: categoryRows, error: categoryError },
    { data: areaRows, error: areaError },
    { data: portfolioRows, error: portfolioError },
  ] = await Promise.all([
    supabase
      .from("provider_categories")
      .select("category_id")
      .eq("provider_id", profileId),
    supabase
      .from("provider_service_areas")
      .select("area_label")
      .eq("provider_id", profileId),
    supabase
      .from("provider_portfolio")
      .select("storage_path, description")
      .eq("provider_id", profileId),
  ]);
  if (categoryError) {
    throw categoryError;
  }
  if (areaError) {
    throw areaError;
  }
  if (portfolioError) {
    throw portfolioError;
  }

  const categoryIds = (categoryRows ?? []).map((row) => row.category_id);
  if (categoryIds.length > 0) {
    const { data: categoryNames, error: categoryNamesError } = await supabase
      .from("service_categories")
      .select("id, name")
      .in("id", categoryIds);
    if (categoryNamesError) {
      throw categoryNamesError;
    }
    draft.categories = (categoryNames ?? []).map((category) => category.name);
  }
  draft.service_areas = (areaRows ?? [])
    .map((row) => row.area_label)
    .filter((area) => area !== profile.city)
    .join(", ");
  draft.portfolio = await Promise.all(
    (portfolioRows ?? []).map(async (item) => ({
      storage_path: item.storage_path,
      description: item.description ?? "",
      preview_url: await createPreviewUrl(item.storage_path),
    }))
  );
  return draft;
}

export async function uploadProviderImage(
  userId: string,
  image: ImagePicker.ImagePickerAsset
): Promise<{ storagePath: string; previewUrl: string }> {
  const mimeType = image.mimeType?.toLowerCase();
  const extensionByMimeType: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  if (!mimeType || !extensionByMimeType[mimeType]) {
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  }
  if (image.fileSize !== null && image.fileSize !== undefined && image.fileSize > 10 * 1024 * 1024) {
    throw new Error("Images must be 10 MB or smaller.");
  }

  const response = await fetch(image.uri);
  if (!response.ok) {
    throw new Error("The selected image could not be read.");
  }
  const imageBlob = await response.blob();
  if (imageBlob.size > 10 * 1024 * 1024) {
    throw new Error("Images must be 10 MB or smaller.");
  }

  const fileName = `${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}.${extensionByMimeType[mimeType]}`;
  const storagePath = `${userId}/${fileName}`;
  const { error: uploadError } = await supabase.storage
    .from("provider-portfolio")
    .upload(storagePath, imageBlob, {
      contentType: mimeType,
      upsert: false,
    });
  if (uploadError) {
    throw uploadError;
  }

  return {
    storagePath,
    previewUrl: await createPreviewUrl(storagePath),
  };
}

export async function submitProviderApplication(
  draft: ProviderDraft
): Promise<void> {
  const { profile, categories, portfolio, serviceAreas } =
    serializeProviderDraft(draft);

  const { error } = await supabase.rpc("submit_provider_application", {
    p_profile: profile,
    p_categories: categories,
    p_portfolio: portfolio,
    p_service_areas: serviceAreas,
  });
  if (error) {
    throw error;
  }
}

export async function saveProviderApplicationDraft(
  draft: ProviderDraft
): Promise<ProviderApplication["verification_status"]> {
  const { profile, categories, portfolio, serviceAreas } =
    serializeProviderDraft(draft);

  const { data, error } = await supabase.rpc(
    "save_provider_application_draft",
    {
      p_profile: profile,
      p_categories: categories,
      p_portfolio: portfolio,
      p_service_areas: serviceAreas,
    }
  );
  if (error) {
    throw error;
  }
  if (
    data !== "incomplete" &&
    data !== "pending" &&
    data !== "approved" &&
    data !== "rejected"
  ) {
    throw new Error("The provider profile returned an invalid verification status.");
  }
  return data;
}

function serializeProviderDraft(draft: ProviderDraft) {
  const profile = {
    full_name: draft.full_name.trim(),
    phone_number: draft.phone_number.trim(),
    email: draft.email.trim().toLowerCase(),
    profile_photo_path: draft.profile_photo_path,
    professional_title: draft.professional_title.trim(),
    primary_profession: draft.primary_profession.trim(),
    years_experience: draft.years_experience,
    biography: draft.biography.trim(),
    qualifications: draft.qualifications.trim(),
    country: draft.country.trim(),
    region: draft.region.trim(),
    city: draft.city.trim(),
    neighborhood: draft.neighborhood.trim(),
    service_radius_km: draft.service_radius_km,
    pricing_type: draft.pricing_type,
    starting_price: draft.starting_price,
    currency: draft.currency.trim().toUpperCase(),
  };
  const serviceAreas = draft.service_areas
    .split(",")
    .map((area) => area.trim())
    .filter(Boolean);

  return {
    profile,
    categories: draft.categories,
    portfolio: draft.portfolio.map((item) => ({
      storage_path: item.storage_path,
      description: item.description,
    })),
    serviceAreas,
  };
}

export function providerErrorMessage(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  const message =
    typeof error === "object" && error !== null && "message" in error
      ? String(error.message)
      : "";

  if (code === "PGRST116") {
    return "Your provider profile could not be found. Try reopening onboarding.";
  }
  if (
    message.toLowerCase().includes("authorized provider") ||
    message.toLowerCase().includes("account_type")
  ) {
    return "This account is not authorized for provider onboarding. Contact an administrator to request provider access.";
  }
  if (message.toLowerCase().includes("complete all required")) {
    return "Complete all required fields before submitting your application.";
  }
  if (message.toLowerCase().includes("category")) {
    return "Choose at least one valid service category.";
  }
  return "We couldn't save your provider application. Please try again.";
}
