import type * as ImagePicker from "expo-image-picker";
import { supabase } from "./supabase";

export type BookingStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "in_progress"
  | "completed"
  | "cancelled";

export interface Booking {
  id: string;
  reference: string;
  customer_user_id: string;
  provider_profile_id: string;
  provider_user_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  provider_name: string;
  provider_title: string | null;
  service_required: string;
  job_description: string;
  customer_location: string;
  preferred_date: string;
  preferred_time: string;
  additional_notes: string | null;
  status: BookingStatus;
  rejection_reason: string | null;
  accepted_at: string | null;
  rejected_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingAttachment {
  id: string;
  photo_url: string | null;
}

export interface BookingStatusHistory {
  id: string;
  previous_status: BookingStatus | null;
  new_status: BookingStatus;
  reason: string | null;
  created_at: string;
}

export interface BookingNotification {
  id: string;
  booking_id: string | null;
  notification_type: string;
  message: string;
  created_at: string;
  read_at: string | null;
}

export interface BookingDetails extends Booking {
  attachments: BookingAttachment[];
  history: BookingStatusHistory[];
}

export interface CreateBookingInput {
  providerProfileId: string;
  serviceRequired: string;
  jobDescription: string;
  customerLocation: string;
  preferredDate: string;
  preferredTime: string;
  additionalNotes: string;
  images: ImagePicker.ImagePickerAsset[];
}

async function signedUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from("booking-attachments")
    .createSignedUrl(path, 60 * 60);
  return error ? null : data.signedUrl;
}

async function withAttachments(
  booking: Booking
): Promise<BookingDetails> {
  const [
    { data: attachmentRows, error: attachmentError },
    { data: historyRows, error: historyError },
  ] = await Promise.all([
    supabase
      .from("booking_attachments")
      .select("id, storage_path")
      .eq("booking_id", booking.id)
      .order("created_at"),
    supabase
      .from("booking_status_history")
      .select("id, previous_status, new_status, reason, created_at")
      .eq("booking_id", booking.id)
      .order("created_at"),
  ]);
  if (attachmentError) {
    throw attachmentError;
  }
  if (historyError) {
    throw historyError;
  }
  const attachments = await Promise.all(
    (attachmentRows ?? []).map(async (item) => ({
      id: item.id,
      photo_url: await signedUrl(item.storage_path),
    }))
  );
  return {
    ...booking,
    attachments,
    history: (historyRows ?? []) as BookingStatusHistory[],
  };
}

export async function uploadBookingImages(
  userId: string,
  images: ImagePicker.ImagePickerAsset[]
): Promise<string[]> {
  if (images.length > 5) {
    throw new Error("Choose no more than five job images.");
  }
  const uploadedPaths: string[] = [];

  try {
    for (const image of images) {
      const mimeType = image.mimeType?.toLowerCase();
      if (!mimeType || !["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
        throw new Error("Job images must be JPEG, PNG, or WebP.");
      }
      if (
        image.fileSize !== null &&
        image.fileSize !== undefined &&
        image.fileSize > 10 * 1024 * 1024
      ) {
        throw new Error("Each job image must be 10 MB or smaller.");
      }
      const response = await fetch(image.uri);
      if (!response.ok) {
        throw new Error("A selected job image could not be read.");
      }
      const blob = await response.blob();
      if (blob.size > 10 * 1024 * 1024) {
        throw new Error("Each job image must be 10 MB or smaller.");
      }
      const extension = mimeType === "image/jpeg" ? "jpg" : mimeType.slice(6);
      const path = `${userId}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}.${extension}`;
      const { error } = await supabase.storage
        .from("booking-attachments")
        .upload(path, blob, { contentType: mimeType, upsert: false });
      if (error) {
        throw error;
      }
      uploadedPaths.push(path);
    }
    return uploadedPaths;
  } catch (error) {
    await Promise.all(
      uploadedPaths.map((path) =>
        supabase.storage.from("booking-attachments").remove([path])
      )
    );
    throw error;
  }
}

export async function createBooking(
  input: CreateBookingInput,
  customerUserId: string
): Promise<string> {
  const uploadedPaths = await uploadBookingImages(customerUserId, input.images);
  const { data, error } = await supabase.rpc("create_booking", {
    p_provider_profile_id: input.providerProfileId,
    p_service_required: input.serviceRequired.trim(),
    p_job_description: input.jobDescription.trim(),
    p_customer_location: input.customerLocation.trim(),
    p_preferred_date: input.preferredDate,
    p_preferred_time: input.preferredTime,
    p_additional_notes: input.additionalNotes.trim() || null,
    p_attachment_paths: uploadedPaths,
  });
  if (error) {
    await Promise.all(
      uploadedPaths.map((path) =>
        supabase.storage.from("booking-attachments").remove([path])
      )
    );
    throw error;
  }
  if (!data) {
    throw new Error("Booking request could not be created.");
  }
  return data;
}

export async function getCustomerBookings(
  userId: string
): Promise<Booking[]> {
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("customer_user_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    throw error;
  }
  return (data ?? []) as Booking[];
}

export async function getProviderProfileId(
  userId: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from("provider_profiles")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data?.id ?? null;
}

export async function getProviderBookings(
  providerProfileId: string
): Promise<Booking[]> {
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("provider_profile_id", providerProfileId)
    .order("preferred_date", { ascending: true })
    .order("preferred_time", { ascending: true });
  if (error) {
    throw error;
  }
  return (data ?? []) as Booking[];
}

export async function getBookingDetails(
  bookingId: string
): Promise<BookingDetails | null> {
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data ? withAttachments(data as Booking) : null;
}

export async function transitionBooking(
  bookingId: string,
  action: "accept" | "reject" | "start" | "complete" | "cancel",
  reason?: string
): Promise<void> {
  const { error } = await supabase.rpc("transition_booking", {
    p_booking_id: bookingId,
    p_action: action,
    p_reason: reason?.trim() || null,
  });
  if (error) {
    throw error;
  }
}

export async function getBookingNotifications(): Promise<
  BookingNotification[]
> {
  const { data, error } = await supabase
    .from("user_notifications")
    .select("id, booking_id, notification_type, message, created_at, read_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) {
    throw error;
  }
  return (data ?? []) as BookingNotification[];
}

export async function markBookingNotificationRead(
  notificationId: string
): Promise<void> {
  const { error } = await supabase
    .from("user_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId);
  if (error) {
    throw error;
  }
}
