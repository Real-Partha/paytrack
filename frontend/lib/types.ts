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
  is_canonical: boolean;
  canonical_for_user_id?: number | null;
  nickname?: string | null;
  i_owe: number;
  net_balance: number;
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
  settled_amount: number;
  remaining: number;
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
  paid_by_me: boolean;
  payer_name?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface MemberSpendItem {
  name: string;
  total_paid: number;
  net_position: number;
}

export interface MemberSpend {
  items: MemberSpendItem[];
  total_trip_spend: number;
}

export interface MySpendBreakdownItem {
  payment_id: number;
  description: string;
  total_amount: number;
  payer_name: string;
  paid_by_me: boolean;
  my_share: number;
  date: string;
}

export interface MySpendBreakdown {
  items: MySpendBreakdownItem[];
  total_my_spend: number;
}

export interface TripMember {
  id: number;
  person_id: number;
  person_name: string;
  person_avatar_color: string;
  added_by_user_name?: string | null;
  linked_user_id?: number | null;
  invitation_status: "none" | "pending" | "accepted" | "rejected";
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
  is_owner: boolean;
  simplify_splits: boolean;
  owner_name: string;
  owner_id: number;
  owner_person_id: number;
  owner_avatar_color: string;
  my_invitation_status?: string | null;
  my_spend: number;
}

export interface TripInvitation {
  member_id: number;
  trip_id: number;
  trip_name: string;
  trip_destination?: string | null;
  invited_by_name: string;
  member_count: number;
  created_at: string;
}

export interface SettlementTransaction {
  from_name: string;
  to_name: string;
  amount: number;
}

export interface NetBalance {
  name: string;
  amount: number;
}

export interface TripSettlements {
  basic: SettlementTransaction[];
  simplified: SettlementTransaction[];
  net_balances: NetBalance[];
  has_splits: boolean;
}

export interface OverviewStats {
  total_this_month: number;
  total_last_month: number;
  total_pending_owed: number;
  total_i_owe: number;
  net_position: number;
  payments_this_month: number;
  largest_payment: number;
  total_all_time: number;
  net_spend_this_month: number;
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

export interface Settlement {
  id: number;
  from_user_id: number;
  from_user_name: string;
  to_user_id: number;
  to_user_name: string;
  amount: number;
  notes?: string;
  splits_settled: number;
  created_at: string;
}

export interface PersonIOwe {
  person_id: number;
  person_name: string;
  person_avatar_color: string;
  total_i_owe: number;
  unsettled_count: number;
}
