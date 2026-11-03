import type { User } from "@supabase/supabase-js";
import type { AccountType, AuthResponse, UserProfile } from "../types/auth.types";
import { supabase } from "./supabase";

interface RegistrationDetails {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  accountType: AccountType;
}

export function getProfileFromUser(user: User): UserProfile | null {
  const fullName = user.user_metadata?.full_name;
  const phoneNumber = user.user_metadata?.phone_number;

  if (
    typeof fullName !== "string" ||
    typeof phoneNumber !== "string"
  ) {
    return null;
  }

  return {
    user_id: user.id,
    full_name: fullName,
    phone_number: phoneNumber,
  };
}

export async function registerWithEmail(
  details: RegistrationDetails
): Promise<AuthResponse> {
  const { data, error } = await supabase.auth.signUp({
    email: details.email.trim().toLowerCase(),
    password: details.password,
    options: {
      data: {
        full_name: details.fullName.trim(),
        phone_number: details.phoneNumber.trim(),
        account_type: details.accountType,
      },
    },
  });

  if (error) {
    throw error;
  }

  return { user: data.user, session: data.session };
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<AuthResponse> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) {
    throw error;
  }

  return { user: data.user, session: data.session };
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(
    email.trim().toLowerCase()
  );

  if (error) {
    throw error;
  }
}

export function getAuthErrorMessage(
  error: unknown,
  action: "register" | "login" | "reset"
): string {
  const errorRecord =
    typeof error === "object" && error !== null
      ? (error as { code?: unknown; message?: unknown; name?: unknown })
      : {};
  const code = typeof errorRecord.code === "string" ? errorRecord.code : "";
  const name = typeof errorRecord.name === "string" ? errorRecord.name : "";
  const message =
    typeof errorRecord.message === "string"
      ? errorRecord.message.toLowerCase()
      : "";

  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Confirm your email address before signing in. Check your inbox for the confirmation link.";
  }
  if (
    code === "invalid_credentials" ||
    message.includes("invalid login credentials")
  ) {
    return "The email address or password is incorrect.";
  }
  if (
    code === "user_already_exists" ||
    message.includes("already registered") ||
    message.includes("already exists")
  ) {
    return "An account with this email address already exists. Try signing in instead.";
  }
  if (code === "weak_password" || message.includes("password should be")) {
    return "Choose a stronger password with at least 8 characters.";
  }
  if (code === "over_email_send_rate_limit" || message.includes("rate limit")) {
    return "Too many requests. Please wait a moment and try again.";
  }
  if (
    code === "signup_disabled" ||
    code === "email_provider_disabled" ||
    message.includes("signups not allowed") ||
    message.includes("signup is disabled") ||
    message.includes("email signups are disabled")
  ) {
    return "New account registration is disabled in this Supabase project. Enable email sign-ups in Supabase Auth settings and try again.";
  }
  if (
    message.includes("invalid supabaseurl") ||
    message.includes("must be a valid http or https url") ||
    message.includes("supabase url")
  ) {
    return "Supabase configuration is invalid. Set EXPO_PUBLIC_SUPABASE_URL to your project's HTTPS URL, add a publishable or anon key, then restart Expo.";
  }
  if (
    name === "TypeError" ||
    message.includes("failed to fetch") ||
    message.includes("network request failed") ||
    message.includes("fetch failed")
  ) {
    return "Couldn't reach Supabase. Check your project URL, public key, internet connection, and whether the Supabase project is active.";
  }

  if (action === "register") {
    return "We couldn't create your account. Check your Supabase Auth settings and project configuration, then try again.";
  }
  if (action === "reset") {
    return "We couldn't send a password reset email. Please try again.";
  }
  return "We couldn't sign you in. Please check your details and try again.";
}