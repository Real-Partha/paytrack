import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { GoogleLogin, type CredentialResponse } from "@react-oauth/google";
import toast from "react-hot-toast";
import { Zap } from "lucide-react";
import axios from "axios";
import { useAuth, type AuthUser } from "@/lib/auth";

const BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  // Already logged in — redirect to dashboard
  useEffect(() => {
    if (user) navigate("/", { replace: true });
  }, [user, navigate]);

  async function handleGoogleSuccess(response: CredentialResponse) {
    if (!response.credential) {
      toast.error("Google sign-in failed — no credential returned");
      return;
    }
    try {
      const { data } = await axios.post<{ access_token: string; user: AuthUser }>(
        `${BASE}/auth/google`,
        { credential: response.credential },
      );
      login(data.access_token, data.user);
      toast.success(`Welcome, ${data.user.display_name}!`);
      navigate("/", { replace: true });
    } catch {
      toast.error("Sign-in failed. Please try again.");
    }
  }

  return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-10">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center shadow-glow mb-4">
            <Zap size={28} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">PayTrack</h1>
          <p className="text-sm text-purple-400 font-medium tracking-wider uppercase mt-1">
            Assistant
          </p>
        </div>

        {/* Card */}
        <div className="bg-bg-secondary border border-bg-border rounded-2xl p-8 shadow-xl">
          <h2 className="text-lg font-semibold text-white text-center mb-1">Welcome back</h2>
          <p className="text-sm text-gray-400 text-center mb-8">
            Sign in to manage your expenses
          </p>

          <div className="flex justify-center">
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={() => toast.error("Google sign-in failed")}
              theme="filled_black"
              shape="rectangular"
              size="large"
              text="signin_with_google"
              logo_alignment="left"
            />
          </div>

          <p className="text-xs text-gray-600 text-center mt-6">
            Only authorised accounts can sign in.
            <br />
            Email/password login coming soon.
          </p>
        </div>
      </div>
    </div>
  );
}
