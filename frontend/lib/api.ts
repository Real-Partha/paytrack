import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import type {
  Payment, Person, PaymentMethod, Category,
  OverviewStats, CategorySpend, TimeSeriesPoint,
  PaymentMethodSpend, PersonOwed, PersonIOwe, Split, Trip, TripMember, LinkedUser,
  TripInvitation, TripSettlements, MySpendBreakdown, MemberSpend, Settlement,
} from "./types";
import type { AuthUser } from "./auth";
import { getStoredToken } from "./auth";

// BACKENDS[0] = primary (Cloud Run/GCP), BACKENDS[1] = fallback (Render)
const BACKENDS = [
  (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, ""),
  (import.meta.env.VITE_API_URL_FALLBACK || "").replace(/\/+$/, ""),
].filter(Boolean);

const BASE = BACKENDS[0];
const api = axios.create({ baseURL: BASE });

// Attach JWT token from localStorage to every request
api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// On network error or 5xx, retry once on the secondary backend.
// On 401, clear token and redirect to /login.
// 4xx other than 401 are application errors — don't retry.
if (BACKENDS[1]) {
  type FallbackConfig = InternalAxiosRequestConfig & { _fallback?: boolean };
  api.interceptors.response.use(undefined, async (error: AxiosError) => {
    const cfg = error.config as FallbackConfig;

    if (error.response?.status === 401) {
      localStorage.removeItem("paytrack_token");
      window.location.href = "/login";
      return Promise.reject(error);
    }

    if (!cfg._fallback && (!error.response || error.response.status >= 500)) {
      cfg._fallback = true;
      cfg.baseURL = BACKENDS[1];
      return axios(cfg);
    }
    return Promise.reject(error);
  });
} else {
  // No fallback configured — still handle 401 redirect
  api.interceptors.response.use(undefined, (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("paytrack_token");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  });
}

// ── Auth / Profile ────────────────────────────────────────────────────────────
export const authApi = {
  me: () => api.get<AuthUser>("/auth/me").then((r) => r.data),

  updateProfile: (data: { display_name?: string; username?: string; avatar_color?: string; show_nickname?: boolean }) =>
    api.patch<AuthUser>("/auth/me", data).then((r) => r.data),

  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api.post<AuthUser>("/auth/me/avatar", form, {
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data);
  },

  checkUsername: (username: string) =>
    api.get<{ available: boolean; username: string }>("/auth/check-username", {
      params: { username },
    }).then((r) => r.data),

  // OTP flow (no auth token required — use axios directly with BASE)
  sendOtp: (email: string, flow: "signup" | "login") =>
    axios.post<{ message: string; is_new_user: boolean }>(`${BASE}/auth/otp/send`, { email, flow })
      .then((r) => r.data),

  verifyLoginOtp: (email: string, otp: string) =>
    axios.post<{ access_token: string; user: AuthUser }>(`${BASE}/auth/otp/verify/login`, { email, otp })
      .then((r) => r.data),

  verifySignupOtp: (email: string, otp: string, display_name: string, username: string) =>
    axios.post<{ access_token: string; user: AuthUser }>(`${BASE}/auth/otp/verify/signup`, {
      email, otp, display_name, username,
    }).then((r) => r.data),

  checkUsernamePublic: (username: string) =>
    axios.get<{ available: boolean; username: string }>(`${BASE}/auth/check-username-public`, {
      params: { username },
    }).then((r) => r.data),

  checkOtp: (email: string, otp: string) =>
    axios.post<{ ok: boolean }>(`${BASE}/auth/otp/check`, { email, otp }).then((r) => r.data),
};

// ── Users ─────────────────────────────────────────────────────────────────────
export const usersApi = {
  lookupByUsername: (username: string) =>
    api.get<LinkedUser>(`/api/users/lookup/${encodeURIComponent(username)}`).then((r) => r.data),
};

// ── Payments ──────────────────────────────────────────────────────────────────
export const paymentsApi = {
  list: (params?: Record<string, unknown>) =>
    api.get<Payment[]>("/api/payments", { params }).then((r) => r.data),

  get: (id: number) =>
    api.get<Payment>(`/api/payments/${id}`).then((r) => r.data),

  create: (data: unknown) =>
    api.post<Payment>("/api/payments", data).then((r) => r.data),

  update: (id: number, data: unknown) =>
    api.put<Payment>(`/api/payments/${id}`, data).then((r) => r.data),

  delete: (id: number) =>
    api.delete(`/api/payments/${id}`),

  uploadImage: (id: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api.post<{ filename: string }>(`/api/payments/${id}/image`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data);
  },

  settleSplit: (paymentId: number, splitId: number, is_settled: boolean) =>
    api.patch<Split>(`/api/payments/${paymentId}/splits/${splitId}`, { is_settled })
      .then((r) => r.data),

  sharedWithMe: (params?: Record<string, unknown>) =>
    api.get<Payment[]>("/api/payments/shared-with-me", { params }).then((r) => r.data),
};

// ── People ────────────────────────────────────────────────────────────────────
export const peopleApi = {
  list: () => api.get<Person[]>("/api/people").then((r) => r.data),
  get: (id: number) => api.get<Person>(`/api/people/${id}`).then((r) => r.data),
  create: (data: unknown) => api.post<Person>("/api/people", data).then((r) => r.data),
  update: (id: number, data: unknown) =>
    api.put<Person>(`/api/people/${id}`, data).then((r) => r.data),
  delete: (id: number) => api.delete(`/api/people/${id}`),
  getSplits: (id: number, settled?: boolean) =>
    api.get<Split[]>(`/api/people/${id}/splits`, { params: { settled } }).then((r) => r.data),

  addContact: (username: string) =>
    api.post<Person>("/api/people/contacts", { username }).then((r) => r.data),

  removeContact: (canonicalPersonId: number) =>
    api.delete(`/api/people/contacts/${canonicalPersonId}`),

  setNickname: (personId: number, nickname: string | null) =>
    api.put<Person>(`/api/people/${personId}/nickname`, { nickname }).then((r) => r.data),
};

// ── Payment Methods ───────────────────────────────────────────────────────────
export const methodsApi = {
  list: () => api.get<PaymentMethod[]>("/api/payment-methods").then((r) => r.data),
  create: (data: unknown) =>
    api.post<PaymentMethod>("/api/payment-methods", data).then((r) => r.data),
  update: (id: number, data: unknown) =>
    api.put<PaymentMethod>(`/api/payment-methods/${id}`, data).then((r) => r.data),
  delete: (id: number) => api.delete(`/api/payment-methods/${id}`),
};

// ── Categories ────────────────────────────────────────────────────────────────
export const categoriesApi = {
  list: () => api.get<Category[]>("/api/categories").then((r) => r.data),
  create: (data: unknown) =>
    api.post<Category>("/api/categories", data).then((r) => r.data),
  update: (id: number, data: unknown) =>
    api.put<Category>(`/api/categories/${id}`, data).then((r) => r.data),
  delete: (id: number) => api.delete(`/api/categories/${id}`),
};

// ── Analytics ─────────────────────────────────────────────────────────────────
export const analyticsApi = {
  overview: () =>
    api.get<OverviewStats>("/api/analytics/overview").then((r) => r.data),
  byCategory: (params?: { date_from?: string; date_to?: string }) =>
    api.get<CategorySpend[]>("/api/analytics/spending-by-category", { params }).then((r) => r.data),
  overTime: (days = 30) =>
    api.get<TimeSeriesPoint[]>("/api/analytics/spending-over-time", { params: { days } }).then((r) => r.data),
  byMethod: () =>
    api.get<PaymentMethodSpend[]>("/api/analytics/payment-methods").then((r) => r.data),
  monthly: (months = 6) =>
    api.get<TimeSeriesPoint[]>("/api/analytics/monthly-comparison", { params: { months } }).then((r) => r.data),
  peopleOwed: () =>
    api.get<PersonOwed[]>("/api/analytics/people-owed").then((r) => r.data),
  peopleIOwe: () =>
    api.get<PersonIOwe[]>("/api/analytics/people-i-owe").then((r) => r.data),
};

// ── Trips ─────────────────────────────────────────────────────────────────────
export const tripsApi = {
  list: () => api.get<Trip[]>("/api/trips").then((r) => r.data),
  get: (id: number) => api.get<Trip>(`/api/trips/${id}`).then((r) => r.data),
  create: (data: unknown) => api.post<Trip>("/api/trips", data).then((r) => r.data),
  update: (id: number, data: unknown) =>
    api.put<Trip>(`/api/trips/${id}`, data).then((r) => r.data),
  delete: (id: number) => api.delete(`/api/trips/${id}`),
  addMember: (tripId: number, username: string) =>
    api.post<TripMember>(`/api/trips/${tripId}/members`, { username }).then((r) => r.data),
  removeMember: (tripId: number, personId: number) =>
    api.delete(`/api/trips/${tripId}/members/${personId}`),

  getInvitations: () =>
    api.get<TripInvitation[]>("/api/trips/invitations").then((r) => r.data),
  respondToInvitation: (memberId: number, accept: boolean) =>
    api.post<{ status: string }>(`/api/trips/invitations/${memberId}/respond`, { accept })
      .then((r) => r.data),
  getSettlements: (tripId: number) =>
    api.get<TripSettlements>(`/api/trips/${tripId}/settlements`).then((r) => r.data),
  toggleSimplify: (tripId: number, simplify_splits: boolean) =>
    api.patch<Trip>(`/api/trips/${tripId}/simplify-splits`, { simplify_splits }).then((r) => r.data),
  leave: (tripId: number) =>
    api.post(`/api/trips/${tripId}/leave`),
  getMySpendBreakdown: (tripId: number) =>
    api.get<MySpendBreakdown>(`/api/trips/${tripId}/my-spend-breakdown`).then((r) => r.data),
  getMemberSpend: (tripId: number) =>
    api.get<MemberSpend>(`/api/trips/${tripId}/member-spend`).then((r) => r.data),
};

// ── Settlements ──────────────────────────────────────────────────────────────
export const settlementsApi = {
  create: (data: { person_id: number; amount: number; direction: "i_paid" | "they_paid"; notes?: string }) =>
    api.post<Settlement>("/api/settlements", data).then((r) => r.data),
  list: (params?: { person_id?: number }) =>
    api.get<Settlement[]>("/api/settlements", { params }).then((r) => r.data),
};

export const imageUrl = (filename: string | null | undefined): string => {
  if (!filename) return "";
  return filename.startsWith("http") ? filename : `${BASE}/uploads/${filename}`;
};

// Bill endpoint is accessed by the browser directly (iframe / anchor), so the
// JWT is passed as a query param since Authorization headers aren't available there.
export const billProxyUrl = (paymentId: number): string => {
  const token = getStoredToken() || "";
  return `${BASE}/api/payments/${paymentId}/bill?v=2&token=${encodeURIComponent(token)}`;
};
