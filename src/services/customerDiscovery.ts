import { supabase } from "./supabase";

export interface ServiceCategory {
  id: string;
  name: string;
}

export interface ApprovedProvider {
  id: string;
  full_name: string;
  professional_title: string | null;
  primary_profession: string | null;
  years_experience: number | null;
  profile_photo_path: string | null;
  country: string;
  region: string | null;
  city: string | null;
  service_radius_km: number | null;
  pricing_type: "fixed" | "hourly" | "negotiable" | null;
  starting_price: number | null;
  currency: string;
  categories: string[];
  service_areas: string[];
  photo_url: string | null;
}

interface ApprovedProviderRow extends Omit<ApprovedProvider, "photo_url"> {}

export interface ProviderPortfolioImage {
  id: string;
  description: string | null;
  photo_url: string | null;
}

export interface ProviderServiceArea {
  country: string;
  region: string | null;
  city: string | null;
  area_label: string;
}

export interface ApprovedProviderProfile extends ApprovedProvider {
  biography: string | null;
  qualifications: string | null;
  portfolio: ProviderPortfolioImage[];
  service_area_details: ProviderServiceArea[];
}

interface ApprovedProviderProfileRow extends Omit<
  ApprovedProviderProfile,
  "photo_url" | "portfolio"
> {
  portfolio: Array<{
    id: string;
    storage_path: string;
    description: string | null;
  }>;
}

let categoriesCache: ServiceCategory[] | null = null;
let categoriesRequest: Promise<ServiceCategory[]> | null = null;
let providersCache: ApprovedProvider[] | null = null;
let providersRequest: Promise<ApprovedProvider[]> | null = null;

export async function getActiveServiceCategories(): Promise<ServiceCategory[]> {
  if (categoriesCache) {
    return categoriesCache;
  }
  if (!categoriesRequest) {
    const request = (async () => {
      const { data, error } = await supabase
        .from("service_categories")
        .select("id, name")
        .eq("is_active", true)
        .order("name");
        if (error) {
          throw error;
        }
        categoriesCache = (data ?? []) as ServiceCategory[];
        return categoriesCache;
    })()
      .finally(() => {
        categoriesRequest = null;
      });
    categoriesRequest = request;
  }
  return categoriesRequest;
}

async function loadApprovedProviders(): Promise<ApprovedProvider[]> {
  const { data, error } = await supabase
    .from("approved_provider_directory")
    .select(
      "id, full_name, professional_title, primary_profession, years_experience, profile_photo_path, country, region, city, service_radius_km, pricing_type, starting_price, currency, categories, service_areas"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    throw error;
  }

  const rows = (data ?? []) as ApprovedProviderRow[];
  return Promise.all(
    rows.map(async (provider) => {
      return {
        ...provider,
        photo_url: await getSignedPhotoUrl(provider.profile_photo_path),
      };
    })
  );
}

async function getSignedPhotoUrl(path: string | null): Promise<string | null> {
  if (!path) {
    return null;
  }
  const { data, error } = await supabase.storage
    .from("provider-portfolio")
    .createSignedUrl(path, 60 * 60);
  return error ? null : data.signedUrl;
}

export async function getApprovedProviderProfile(
  providerId: string
): Promise<ApprovedProviderProfile | null> {
  const { data, error } = await supabase
    .from("approved_provider_profile_details")
    .select(
      "id, full_name, professional_title, primary_profession, years_experience, profile_photo_path, country, region, city, service_radius_km, pricing_type, starting_price, currency, categories, service_areas, biography, qualifications, portfolio, service_area_details"
    )
    .eq("id", providerId)
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!data) {
    return null;
  }

  const provider = data as unknown as ApprovedProviderProfileRow;
  const [photoUrl, portfolio] = await Promise.all([
    getSignedPhotoUrl(provider.profile_photo_path),
    Promise.all(
      provider.portfolio.map(async (item) => ({
        id: item.id,
        description: item.description,
        photo_url: await getSignedPhotoUrl(item.storage_path),
      }))
    ),
  ]);

  return { ...provider, photo_url: photoUrl, portfolio };
}

export async function getApprovedProviders(
  refresh = false
): Promise<ApprovedProvider[]> {
  if (refresh) {
    providersCache = null;
  }
  if (providersCache) {
    return providersCache;
  }
  if (!providersRequest) {
    providersRequest = loadApprovedProviders()
      .then((providers) => {
        providersCache = providers;
        return providers;
      })
      .finally(() => {
        providersRequest = null;
      });
  }
  return providersRequest;
}

export function filterProviders(
  providers: ApprovedProvider[],
  query: string,
  category?: string | null
): ApprovedProvider[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const normalizedCategory = category?.trim().toLocaleLowerCase();

  return providers.filter((provider) => {
    const matchesCategory =
      !normalizedCategory ||
      provider.categories.some(
        (name) => name.toLocaleLowerCase() === normalizedCategory
      );
    if (!matchesCategory) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }
    const searchableText = [
      provider.full_name,
      provider.professional_title,
      provider.primary_profession,
      provider.city,
      provider.region,
      provider.country,
      ...provider.service_areas,
      ...provider.categories,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase();
    return searchableText.includes(normalizedQuery);
  });
}

export function clearCustomerDiscoveryCache(): void {
  categoriesCache = null;
  providersCache = null;
}
