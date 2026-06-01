import axios from "axios";
import type {
  Payment, Person, PaymentMethod, Category,
  OverviewStats, CategorySpend, TimeSeriesPoint,
  PaymentMethodSpend, PersonOwed, Split, Trip, TripMember,
} from "./types";

const BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

const api = axios.create({ baseURL: BASE });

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
};

// ── Trips ─────────────────────────────────────────────────────────────────────
export const tripsApi = {
  list: () => api.get<Trip[]>("/api/trips").then((r) => r.data),
  get: (id: number) => api.get<Trip>(`/api/trips/${id}`).then((r) => r.data),
  create: (data: unknown) => api.post<Trip>("/api/trips", data).then((r) => r.data),
  update: (id: number, data: unknown) =>
    api.put<Trip>(`/api/trips/${id}`, data).then((r) => r.data),
  delete: (id: number) => api.delete(`/api/trips/${id}`),
  addMember: (tripId: number, person_id: number) =>
    api.post<TripMember>(`/api/trips/${tripId}/members`, { person_id }).then((r) => r.data),
  removeMember: (tripId: number, personId: number) =>
    api.delete(`/api/trips/${tripId}/members/${personId}`),
};

export const imageUrl = (filename: string | null | undefined): string => {
  if (!filename) return "";
  return filename.startsWith("http") ? filename : `${BASE}/uploads/${filename}`;
};

// Wrap a PDF URL in Google Docs Viewer for reliable cross-origin inline embedding.
// Cloudinary raw resources don't support transformation flags (fl_attachment etc.),
// so we delegate rendering to Google Docs Viewer instead.
export const pdfEmbedUrl = (url: string): string =>
  `https://docs.google.com/viewer?url=${encodeURIComponent(url)}&embedded=true`;
