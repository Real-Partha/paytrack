import { Navigate, Routes, Route } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { useAuth } from "@/lib/auth";
import Sidebar from "../components/layout/Sidebar";
import MobileNav from "../components/layout/MobileNav";
import LoginPage from "../app/login/page";
import Dashboard from "../app/page";
import PaymentsPage from "../app/payments/page";
import NewPayment from "../app/payments/new/page";
import PaymentDetail from "../app/payments/[id]/page";
import EditPayment from "../app/payments/[id]/edit/page";
import PeoplePage from "../app/people/page";
import PersonDetail from "../app/people/[id]/page";
import PaymentMethodsPage from "../app/payment-methods/page";
import CategoriesPage from "../app/categories/page";
import AnalyticsPage from "../app/analytics/page";
import TripsPage from "../app/trips/page";
import NewTrip from "../app/trips/new/page";
import TripDetail from "../app/trips/[id]/page";
import ProfilePage from "../app/profile/page";

const TOAST_OPTS = {
  style: {
    background: "#111122",
    color: "#fff",
    border: "1px solid rgba(124,58,237,0.3)",
    borderRadius: "12px",
    fontSize: "14px",
  },
  success: { iconTheme: { primary: "#10b981", secondary: "#fff" } },
  error: { iconTheme: { primary: "#ef4444", secondary: "#fff" } },
} as const;

function ProtectedLayout() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="bg-bg-primary min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="bg-bg-primary text-white antialiased min-h-screen">
      <Sidebar />
      <main className="lg:pl-64 min-h-screen pb-20 lg:pb-0">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/payments" element={<PaymentsPage />} />
          <Route path="/payments/new" element={<NewPayment />} />
          <Route path="/payments/:id" element={<PaymentDetail />} />
          <Route path="/payments/:id/edit" element={<EditPayment />} />
          <Route path="/people" element={<PeoplePage />} />
          <Route path="/people/:id" element={<PersonDetail />} />
          <Route path="/payment-methods" element={<PaymentMethodsPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/trips" element={<TripsPage />} />
          <Route path="/trips/new" element={<NewTrip />} />
          <Route path="/trips/:id" element={<TripDetail />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Routes>
      </main>
      <MobileNav />
    </div>
  );
}

export default function App() {
  return (
    <>
      <Toaster position="top-right" toastOptions={TOAST_OPTS} />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/*" element={<ProtectedLayout />} />
      </Routes>
    </>
  );
}
