export interface LinkedUser {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  avatar_color: string;
}

export interface Person {
  id: number;
  name: string;
  phone?: string;
  email?: string;
  avatar_color: string;
  notes?: string;
  total_owed: number;
  created_at: string;
  linked_user_id?: number | null;
  linked_user?: LinkedUser | null;
}

export interface PaymentMethod {
  id: number;
  type: "UPI" | "CARD" | "CASH" | "NETBANKING";
  name: string;
  upi_id?: string;
  card_last4?: string;
  card_type?: "VISA" | "MASTERCARD" | "AMEX" | "RUPAY" | "OTHER";
  bank_name?: string;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  icon: string;
  color: string;
  is_default: boolean;
  total_spent: number;
  created_at: string;
}

export interface Split {
  id: number;
  payment_id: number;
  person_id: number;
  person_name: string;
  person_avatar_color: string;
  amount: number;
  is_settled: boolean;
  settled_at?: string;
  notes?: string;
  created_at: string;
}

export interface Payment {
  id: number;
  amount: number;
  description: string;
  merchant?: string;
  date: string;
  category_id?: number;
  category_name?: string;
  category_icon?: string;
  category_color?: string;
  payment_method_id?: number;
  payment_method_name?: string;
  payment_method_type?: string;
  trip_id?: number;
  trip_name?: string;
  bill_image_path?: string;
  notes?: string;
  is_split: boolean;
  splits: Split[];
  created_at: string;
  updated_at?: string;
}

export interface TripMember {
  id: number;
  person_id: number;
  person_name: string;
  person_avatar_color: string;
}

export interface Trip {
  id: number;
  name: string;
  destination?: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  created_at: string;
  members: TripMember[];
  total_spent: number;
  payment_count: number;
}

export interface OverviewStats {
  total_this_month: number;
  total_last_month: number;
  total_pending_owed: number;
  payments_this_month: number;
  largest_payment: number;
  total_all_time: number;
}

export interface CategorySpend {
  category_id?: number;
  category_name: string;
  category_icon: string;
  category_color: string;
  total: number;
  count: number;
}

export interface TimeSeriesPoint {
  date: string;
  amount: number;
}

export interface PaymentMethodSpend {
  method_id?: number;
  method_name: string;
  method_type: string;
  total: number;
  count: number;
}

export interface PersonOwed {
  person_id: number;
  person_name: string;
  person_avatar_color: string;
  total_owed: number;
  unsettled_count: number;
}
