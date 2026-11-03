import type { Session, User } from "@supabase/supabase-js";

export type AccountType = "customer" | "provider";

export interface UserProfile {
  user_id: string;
  full_name: string;
  phone_number: string;
}

export interface SignUpFormData {
  full_name: string;
  email: string;
  phone_number: string;
  password: string;
  confirm_password: string;
  account_type: AccountType;
  accept_terms: boolean;
}

export interface LoginFormData {
  email: string;
  password: string;
  remember_me: boolean;
}

export interface AuthResponse {
  user: User | null;
  session: Session | null;
}
