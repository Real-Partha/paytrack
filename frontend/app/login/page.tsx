"use client";
import {
  useEffect, useRef, useState, useCallback, type KeyboardEvent,
  type ChangeEvent,
} from "react";
import { useNavigate } from "react-router-dom";
import { GoogleLogin, type CredentialResponse } from "@react-oauth/google";
import { motion, AnimatePresence } from "framer-motion";
import {
  Zap, Mail, ArrowLeft, ArrowRight, Check, X,
  Loader2, AtSign, User, RefreshCw, Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";
import axios from "axios";
import { useAuth, type AuthUser } from "@/lib/auth";
import { authApi } from "@/lib/api";
import { cn } from "@/lib/utils";

const BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");

type Stage = "welcome" | "email" | "otp" | "profile";
type MascotMood = "idle" | "curious" | "shy" | "happy" | "sad";
type UsernameState = "idle" | "checking" | "available" | "taken" | "invalid";

// ── Floating background particles ────────────────────────────────────────────
const SYMBOLS = ["₹", "$", "€", "⚡", "✦", "%", "◈", "∞", "◆", "✧", "⬡", "◉"];
const PARTICLE_COUNT = 22;

function FloatingParticles() {
  const particles = useRef(
    Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
      id: i,
      symbol: SYMBOLS[i % SYMBOLS.length],
      left: Math.random() * 100,
      size: 11 + Math.random() * 18,
      duration: 12 + Math.random() * 16,
      delay: Math.random() * 14,
      driftDuration: 4 + Math.random() * 4,
      driftDelay: Math.random() * 4,
    }))
  ).current;

  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      {particles.map((p) => (
        <div
          key={p.id}
          className="absolute animate-float-up animate-float-drift"
          style={{
            left: `${p.left}%`,
            bottom: "-40px",
            fontSize: `${p.size}px`,
            color: "rgba(124,58,237,0.12)",
            fontWeight: 700,
            animationDuration: `${p.duration}s, ${p.driftDuration}s`,
            animationDelay: `${p.delay}s, ${p.driftDelay}s`,
          }}
        >
          {p.symbol}
        </div>
      ))}
    </div>
  );
}

// ── Mascot ────────────────────────────────────────────────────────────────────
function SparkMascot({ mood, shaking }: { mood: MascotMood; shaking: boolean }) {
  const isHiding = mood === "shy";
  const isHappy = mood === "happy";
  const isSad = mood === "sad";
  const isCurious = mood === "curious";

  return (
    <motion.div
      className={cn("relative w-32 h-32 mx-auto select-none", shaking && "animate-shake")}
      animate={isHappy ? { y: [0, -16, -6, -12, -4, 0] } : { y: 0 }}
      transition={{ duration: 0.7, ease: "easeOut" }}
    >
      {/* Glow halo */}
      <motion.div
        className="absolute inset-0 rounded-full blur-2xl"
        animate={{
          backgroundColor: isHappy
            ? "rgba(16,185,129,0.25)"
            : isSad
            ? "rgba(239,68,68,0.15)"
            : "rgba(124,58,237,0.18)",
          scale: isHappy ? 1.3 : 1,
        }}
        transition={{ duration: 0.5 }}
      />

      {/* Head */}
      <motion.div
        className="absolute inset-0 rounded-[2rem] border-2 overflow-hidden"
        animate={{
          borderColor: isHappy
            ? "rgba(16,185,129,0.7)"
            : isSad
            ? "rgba(239,68,68,0.5)"
            : isHiding
            ? "rgba(124,58,237,0.3)"
            : "rgba(124,58,237,0.6)",
          backgroundColor: "#0d0d1a",
          rotateZ: isCurious ? -5 : isSad ? 3 : 0,
        }}
        transition={{ duration: 0.4 }}
        style={{ boxShadow: "inset 0 0 30px rgba(124,58,237,0.08)" }}
      >
        {/* Subtle inner shimmer */}
        <div className="absolute inset-0 animate-shimmer opacity-30" />
      </motion.div>

      {/* Eyes container */}
      <div className="absolute inset-0 flex items-center justify-around px-5 pt-1">
        {/* Left eye */}
        <motion.div
          className="relative w-8 h-8 rounded-full flex items-center justify-center overflow-hidden"
          animate={{
            backgroundColor: isHappy
              ? "rgba(16,185,129,0.9)"
              : isSad
              ? "rgba(239,68,68,0.7)"
              : "rgba(124,58,237,0.9)",
            scaleX: isSad ? 1.3 : 1,
            scaleY: isCurious ? 1.2 : isSad ? 0.5 : 1,
          }}
          transition={{ duration: 0.3 }}
        >
          {/* Pupil */}
          <motion.div
            className="w-3 h-3 rounded-full bg-[#0d0d1a]"
            animate={{ x: isCurious ? 2 : 0 }}
          />
          {/* Shine */}
          <div className="absolute top-1 left-1 w-2 h-2 rounded-full bg-white/60" />
          {/* Blink overlay */}
          <motion.div
            className="absolute inset-0 rounded-full bg-[#0d0d1a]"
            animate={{ scaleY: [1, 1, 1, 0.05, 1] }}
            transition={{ duration: 4, repeat: Infinity, repeatDelay: 2, ease: "easeInOut" }}
            style={{ transformOrigin: "center" }}
          />
        </motion.div>

        {/* Right eye */}
        <motion.div
          className="relative w-8 h-8 rounded-full flex items-center justify-center overflow-hidden"
          animate={{
            backgroundColor: isHappy
              ? "rgba(16,185,129,0.9)"
              : isSad
              ? "rgba(239,68,68,0.7)"
              : "rgba(124,58,237,0.9)",
            scaleX: isSad ? 1.3 : 1,
            scaleY: isCurious ? 1.2 : isSad ? 0.5 : 1,
          }}
          transition={{ duration: 0.3 }}
        >
          <motion.div
            className="w-3 h-3 rounded-full bg-[#0d0d1a]"
            animate={{ x: isCurious ? -2 : 0 }}
          />
          <div className="absolute top-1 left-1 w-2 h-2 rounded-full bg-white/60" />
          <motion.div
            className="absolute inset-0 rounded-full bg-[#0d0d1a]"
            animate={{ scaleY: [1, 1, 1, 0.05, 1] }}
            transition={{ duration: 4, repeat: Infinity, repeatDelay: 3.3, ease: "easeInOut" }}
            style={{ transformOrigin: "center" }}
          />
        </motion.div>
      </div>

      {/* Mouth / expression */}
      <div className="absolute bottom-5 left-0 right-0 flex justify-center">
        <motion.div
          animate={{
            width: isHappy ? 28 : isSad ? 20 : 14,
            height: isHappy ? 10 : isSad ? 8 : 5,
            borderRadius: isHappy ? "0 0 14px 14px" : isSad ? "14px 14px 0 0" : "4px",
            backgroundColor: isHappy
              ? "rgba(16,185,129,0.8)"
              : isSad
              ? "rgba(239,68,68,0.6)"
              : "rgba(124,58,237,0.5)",
          }}
          transition={{ duration: 0.3 }}
        />
      </div>

      {/* LEFT hand — covers left eye when shy */}
      <motion.div
        className="absolute w-6 h-10 rounded-full"
        style={{
          background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
          transformOrigin: "bottom center",
          top: "18px",
          left: "6px",
        }}
        animate={
          isHiding
            ? { x: 18, y: -8, rotate: -30, opacity: 1 }
            : { x: -22, y: 10, rotate: 15, opacity: 0.7 }
        }
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      />

      {/* RIGHT hand — covers right eye when shy */}
      <motion.div
        className="absolute w-6 h-10 rounded-full"
        style={{
          background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
          transformOrigin: "bottom center",
          top: "18px",
          right: "6px",
        }}
        animate={
          isHiding
            ? { x: -18, y: -8, rotate: 30, opacity: 1 }
            : { x: 22, y: 10, rotate: -15, opacity: 0.7 }
        }
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      />

      {/* Happy sparkles */}
      <AnimatePresence>
        {isHappy &&
          [0, 1, 2, 3, 4, 5].map((i) => (
            <motion.div
              key={i}
              className="absolute text-emerald-400 font-bold pointer-events-none"
              style={{
                top: `${20 + Math.sin((i / 6) * Math.PI * 2) * 35}%`,
                left: `${50 + Math.cos((i / 6) * Math.PI * 2) * 55}%`,
                fontSize: "10px",
              }}
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: [0, 1, 0], scale: [0, 1.4, 0], rotate: [0, 180] }}
              transition={{ delay: i * 0.06, duration: 0.6 }}
            >
              ✦
            </motion.div>
          ))}
      </AnimatePresence>
    </motion.div>
  );
}

// ── OTP input boxes ───────────────────────────────────────────────────────────
function OtpInput({
  value,
  onChange,
  onComplete,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete: () => void;
  disabled: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  function focus(i: number) {
    refs.current[i]?.focus();
  }

  function handleChange(i: number, e: ChangeEvent<HTMLInputElement>) {
    const char = e.target.value.replace(/\D/g, "").slice(-1);
    const arr = digits.slice();
    arr[i] = char;
    const next = arr.join("").slice(0, 6);
    onChange(next);
    if (char && i < 5) setTimeout(() => focus(i + 1), 10);
    if (next.length === 6) setTimeout(onComplete, 120);
  }

  function handleKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace") {
      if (digits[i]) {
        const arr = digits.slice();
        arr[i] = "";
        onChange(arr.join(""));
      } else if (i > 0) {
        focus(i - 1);
      }
    } else if (e.key === "ArrowLeft" && i > 0) {
      focus(i - 1);
    } else if (e.key === "ArrowRight" && i < 5) {
      focus(i + 1);
    }
  }

  function handlePaste(e: React.ClipboardEvent) {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (text) {
      onChange(text);
      focus(Math.min(text.length, 5));
      if (text.length === 6) setTimeout(onComplete, 120);
    }
    e.preventDefault();
  }

  return (
    <div className="flex gap-2 justify-center">
      {digits.map((d, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.06 }}
        >
          <input
            ref={(el) => { refs.current[i] = el; }}
            type="text"
            inputMode="numeric"
            maxLength={1}
            value={d}
            disabled={disabled}
            onChange={(e) => handleChange(i, e)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.target.select()}
            className={cn(
              "w-11 h-14 text-center text-xl font-bold rounded-xl border-2 outline-none transition-all duration-200",
              "bg-bg-card text-white caret-purple-400",
              d
                ? "border-purple-500 shadow-[0_0_12px_rgba(124,58,237,0.4)] scale-105"
                : "border-bg-border focus:border-purple-500/60",
              disabled && "opacity-50 cursor-not-allowed"
            )}
          />
        </motion.div>
      ))}
    </div>
  );
}

// ── Username field (with live check) ─────────────────────────────────────────
function UsernameField({
  value,
  onChange,
  state,
  message,
}: {
  value: string;
  onChange: (v: string) => void;
  state: UsernameState;
  message: string;
}) {
  return (
    <div>
      <div className="relative">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 text-sm font-medium">@</span>
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
          placeholder="your_username"
          maxLength={30}
          className={cn(
            "w-full bg-bg-card border-2 rounded-xl pl-8 pr-10 py-3 text-white text-sm placeholder:text-gray-600 outline-none transition-all",
            state === "available" && "border-emerald-500/60",
            state === "taken" && "border-red-500/60",
            state === "invalid" && "border-orange-500/60",
            state === "idle" || state === "checking" ? "border-bg-border focus:border-purple-500/60" : "",
          )}
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          {state === "checking" && <Loader2 size={15} className="text-gray-400 animate-spin" />}
          {state === "available" && <Check size={15} className="text-emerald-400" />}
          {state === "taken" && <X size={15} className="text-red-400" />}
          {state === "invalid" && <X size={15} className="text-orange-400" />}
        </div>
      </div>
      {message && (
        <p className={cn(
          "text-xs mt-1.5 ml-1",
          state === "available" && "text-emerald-400",
          state === "taken" && "text-red-400",
          state === "invalid" && "text-orange-400",
          state === "checking" && "text-gray-400",
        )}>
          {message}
        </p>
      )}
    </div>
  );
}

// ── Stage transition variants ─────────────────────────────────────────────────
const stageVariants = {
  enter: { opacity: 0, x: 24, filter: "blur(4px)" },
  center: { opacity: 1, x: 0, filter: "blur(0px)" },
  exit: { opacity: 0, x: -24, filter: "blur(4px)" },
};

// ── Main page ─────────────────────────────────────────────────────────────────
export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [stage, setStage] = useState<Stage>("welcome");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [isSignup, setIsSignup] = useState(false);

  const [loading, setLoading] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [mascotMood, setMascotMood] = useState<MascotMood>("idle");

  const [usernameState, setUsernameState] = useState<UsernameState>("idle");
  const [usernameMsg, setUsernameMsg] = useState("");
  const usernameDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [otpCooldown, setOtpCooldown] = useState(0);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (user) navigate("/", { replace: true });
  }, [user, navigate]);

  // Idle float animation
  useEffect(() => {
    if (stage === "welcome") setMascotMood("idle");
    if (stage === "email") setMascotMood("curious");
    if (stage === "otp") setMascotMood("shy");
    if (stage === "profile") setMascotMood("happy");
  }, [stage]);

  function shake() {
    setShaking(true);
    setMascotMood("sad");
    setTimeout(() => {
      setShaking(false);
      setMascotMood(stage === "otp" ? "shy" : "curious");
    }, 700);
  }

  function startCooldown(seconds = 60) {
    setOtpCooldown(seconds);
    if (cooldownRef.current) clearInterval(cooldownRef.current);
    cooldownRef.current = setInterval(() => {
      setOtpCooldown((c) => {
        if (c <= 1) {
          clearInterval(cooldownRef.current!);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  }

  // ── Google sign-in ──────────────────────────────────────────────────────────
  async function handleGoogleSuccess(response: CredentialResponse) {
    if (!response.credential) return;
    try {
      const { data } = await axios.post<{ access_token: string; user: AuthUser }>(
        `${BASE}/auth/google`,
        { credential: response.credential },
      );
      setMascotMood("happy");
      setTimeout(() => {
        login(data.access_token, data.user);
        toast.success(`Welcome, ${data.user.display_name}!`);
        navigate("/", { replace: true });
      }, 600);
    } catch {
      shake();
      toast.error("Google sign-in failed. Please try again.");
    }
  }

  // ── Email step ──────────────────────────────────────────────────────────────
  async function handleEmailContinue() {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@")) {
      shake();
      toast.error("Enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      // Try login first; if 404, it's a new user → signup
      let flow: "login" | "signup" = "login";
      let data;
      try {
        data = await authApi.sendOtp(trimmed, "login");
        setIsSignup(false);
      } catch (err: unknown) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) {
          flow = "signup";
          data = await authApi.sendOtp(trimmed, "signup");
          setIsSignup(true);
        } else {
          throw err;
        }
      }
      void data;
      void flow;
      startCooldown(60);
      setStage("otp");
    } catch (err: unknown) {
      shake();
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(msg || "Failed to send OTP. Try again.");
    } finally {
      setLoading(false);
    }
  }

  // ── OTP step ────────────────────────────────────────────────────────────────
  async function handleOtpSubmit() {
    if (otp.length < 6) return;
    setLoading(true);
    try {
      if (isSignup) {
        // Validate OTP first (without consuming it) before moving to profile
        await authApi.checkOtp(email.trim().toLowerCase(), otp);
        // OTP is valid — move to profile setup
        const suggested = email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 28);
        setUsername(suggested);
        checkUsernameAvail(suggested);
        setStage("profile");
      } else {
        const data = await authApi.verifyLoginOtp(email.trim().toLowerCase(), otp);
        setMascotMood("happy");
        setTimeout(() => {
          login(data.access_token, data.user);
          toast.success(`Welcome back, ${data.user.display_name}!`);
          navigate("/", { replace: true });
        }, 700);
      }
    } catch (err: unknown) {
      shake();
      setOtp("");
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(msg || "Incorrect code. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (otpCooldown > 0) return;
    setLoading(true);
    try {
      await authApi.sendOtp(email.trim().toLowerCase(), isSignup ? "signup" : "login");
      startCooldown(60);
      setOtp("");
      toast.success("New code sent!");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(msg || "Failed to resend OTP.");
    } finally {
      setLoading(false);
    }
  }

  // ── Username check ──────────────────────────────────────────────────────────
  const checkUsernameAvail = useCallback((val: string) => {
    if (usernameDebounce.current) clearTimeout(usernameDebounce.current);
    if (!val) { setUsernameState("idle"); setUsernameMsg(""); return; }
    if (!/^[a-z0-9_]{3,30}$/.test(val)) {
      setUsernameState("invalid");
      setUsernameMsg("3–30 chars: letters, digits, underscores");
      return;
    }
    setUsernameState("checking");
    setUsernameMsg("Checking…");
    usernameDebounce.current = setTimeout(async () => {
      try {
        const res = await authApi.checkUsernamePublic(val);
        if (res.available) { setUsernameState("available"); setUsernameMsg("Available!"); }
        else { setUsernameState("taken"); setUsernameMsg("Already taken"); }
      } catch { setUsernameState("idle"); setUsernameMsg(""); }
    }, 700);
  }, []);

  function handleUsernameChange(val: string) {
    setUsername(val);
    checkUsernameAvail(val);
  }

  // ── Profile / signup submit ─────────────────────────────────────────────────
  async function handleSignupSubmit() {
    if (!displayName.trim()) { shake(); toast.error("Enter your display name."); return; }
    if (usernameState !== "available") { shake(); toast.error("Choose an available username."); return; }
    setLoading(true);
    try {
      const data = await authApi.verifySignupOtp(
        email.trim().toLowerCase(),
        otp,
        displayName.trim(),
        username,
      );
      setMascotMood("happy");
      setTimeout(() => {
        login(data.access_token, data.user);
        toast.success(`Welcome to PayTrack, ${data.user.display_name}!`);
        navigate("/", { replace: true });
      }, 700);
    } catch (err: unknown) {
      shake();
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(msg || "Sign-up failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const canSaveProfile =
    displayName.trim().length > 0 &&
    usernameState === "available" &&
    !loading;

  return (
    <div className="login-gradient-bg min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <FloatingParticles />

      {/* Animated aurora rings */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <motion.div
          className="absolute rounded-full border border-purple-500/8"
          style={{ width: 600, height: 600, top: "50%", left: "50%", x: "-50%", y: "-50%" }}
          animate={{ scale: [1, 1.08, 1], opacity: [0.4, 0.7, 0.4] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="absolute rounded-full border border-pink-500/6"
          style={{ width: 820, height: 820, top: "50%", left: "50%", x: "-50%", y: "-50%" }}
          animate={{ scale: [1, 1.05, 1], opacity: [0.3, 0.5, 0.3] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        />
      </div>

      <div className="w-full max-w-sm relative z-10">
        {/* Logo */}
        <motion.div
          className="flex flex-col items-center mb-8"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <motion.div
            className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center mb-3"
            animate={{ boxShadow: ["0 0 20px rgba(124,58,237,0.4)", "0 0 35px rgba(236,72,153,0.5)", "0 0 20px rgba(124,58,237,0.4)"] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          >
            <Zap size={24} className="text-white" />
          </motion.div>
          <h1 className="text-xl font-bold text-white tracking-tight">PayTrack</h1>
          <p className="text-[10px] text-purple-400 font-semibold tracking-[0.25em] uppercase mt-0.5">Assistant</p>
        </motion.div>

        {/* Mascot — shown in all stages */}
        <motion.div
          className="mb-6"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
        >
          <motion.div
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
          >
            <SparkMascot mood={mascotMood} shaking={shaking} />
          </motion.div>
        </motion.div>

        {/* Card */}
        <motion.div
          className="bg-bg-secondary/80 backdrop-blur-xl border border-bg-border rounded-2xl shadow-card overflow-hidden"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.5 }}
          style={{ boxShadow: "0 0 0 1px rgba(124,58,237,0.08), 0 20px 60px rgba(0,0,0,0.5)" }}
        >
          {/* Gradient top strip */}
          <div className="h-[2px] bg-gradient-to-r from-purple-600 via-pink-500 to-cyan-500 animated-gradient" />

          {/* Stage content */}
          <div className="p-6">
            <AnimatePresence mode="wait">

              {/* ── Welcome ────────────────────────────────────────────────── */}
              {stage === "welcome" && (
                <motion.div
                  key="welcome"
                  variants={stageVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.28 }}
                >
                  <h2 className="text-lg font-bold text-white text-center mb-1">Welcome to PayTrack</h2>
                  <p className="text-sm text-gray-400 text-center mb-6">Your smart payment assistant</p>

                  {/* Google button */}
                  <div className="flex justify-center mb-4">
                    <GoogleLogin
                      onSuccess={handleGoogleSuccess}
                      onError={() => { shake(); toast.error("Google sign-in failed"); }}
                      theme="filled_black"
                      shape="rectangular"
                      size="large"
                      text="continue_with"
                      logo_alignment="left"
                    />
                  </div>

                  {/* Divider */}
                  <div className="flex items-center gap-3 my-5">
                    <div className="flex-1 h-px bg-bg-border" />
                    <span className="text-xs text-gray-600 font-medium">or</span>
                    <div className="flex-1 h-px bg-bg-border" />
                  </div>

                  {/* Email button */}
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setStage("email")}
                    className="w-full flex items-center justify-center gap-2.5 py-3 rounded-xl border border-bg-border bg-bg-card hover:border-purple-500/40 hover:bg-bg-hover text-white text-sm font-medium transition-all"
                  >
                    <Mail size={16} className="text-purple-400" />
                    Continue with Email
                  </motion.button>

                  <p className="text-[11px] text-gray-600 text-center mt-4">
                    New users get an account automatically
                  </p>
                </motion.div>
              )}

              {/* ── Email ──────────────────────────────────────────────────── */}
              {stage === "email" && (
                <motion.div
                  key="email"
                  variants={stageVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.28 }}
                >
                  <button
                    onClick={() => setStage("welcome")}
                    className="flex items-center gap-1.5 text-gray-500 hover:text-white text-xs mb-4 transition-colors"
                  >
                    <ArrowLeft size={13} /> Back
                  </button>

                  <h2 className="text-base font-bold text-white mb-1">Enter your email</h2>
                  <p className="text-xs text-gray-400 mb-5">We'll send a verification code to sign in or create your account.</p>

                  <div className="relative mb-4">
                    <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      autoFocus
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleEmailContinue()}
                      placeholder="you@example.com"
                      className="w-full bg-bg-card border-2 border-bg-border focus:border-purple-500/60 rounded-xl pl-10 pr-4 py-3 text-white text-sm placeholder:text-gray-600 outline-none transition-all"
                    />
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleEmailContinue}
                    disabled={loading}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-60 shadow-glow"
                  >
                    {loading ? <Loader2 size={16} className="animate-spin" /> : <><span>Send Code</span><ArrowRight size={15} /></>}
                  </motion.button>
                </motion.div>
              )}

              {/* ── OTP ────────────────────────────────────────────────────── */}
              {stage === "otp" && (
                <motion.div
                  key="otp"
                  variants={stageVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.28 }}
                >
                  <button
                    onClick={() => { setStage("email"); setOtp(""); }}
                    className="flex items-center gap-1.5 text-gray-500 hover:text-white text-xs mb-4 transition-colors"
                  >
                    <ArrowLeft size={13} /> Change email
                  </button>

                  <div className="text-center mb-5">
                    <h2 className="text-base font-bold text-white mb-1">
                      {isSignup ? "Verify your email" : "Welcome back!"}
                    </h2>
                    <p className="text-xs text-gray-400">
                      Code sent to{" "}
                      <span className="text-purple-300 font-medium">
                        {email.length > 28 ? email.slice(0, 28) + "…" : email}
                      </span>
                    </p>
                  </div>

                  <OtpInput
                    value={otp}
                    onChange={setOtp}
                    onComplete={handleOtpSubmit}
                    disabled={loading}
                  />

                  <div className="mt-5">
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={handleOtpSubmit}
                      disabled={loading || otp.length < 6}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-50 shadow-glow"
                    >
                      {loading ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : isSignup ? (
                        <><span>Verify & Continue</span><ArrowRight size={15} /></>
                      ) : (
                        <><Check size={15} /><span>Sign In</span></>
                      )}
                    </motion.button>
                  </div>

                  {/* Resend */}
                  <div className="flex justify-center mt-4">
                    <button
                      onClick={handleResendOtp}
                      disabled={otpCooldown > 0 || loading}
                      className={cn(
                        "flex items-center gap-1.5 text-xs font-medium transition-colors",
                        otpCooldown > 0 || loading
                          ? "text-gray-600 cursor-not-allowed"
                          : "text-purple-400 hover:text-purple-300"
                      )}
                    >
                      <RefreshCw size={12} className={otpCooldown > 0 ? "" : "animate-spin-once"} />
                      {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : "Resend code"}
                    </button>
                  </div>
                </motion.div>
              )}

              {/* ── Profile (signup) ───────────────────────────────────────── */}
              {stage === "profile" && (
                <motion.div
                  key="profile"
                  variants={stageVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.28 }}
                >
                  <button
                    onClick={() => { setStage("otp"); setOtp(""); }}
                    className="flex items-center gap-1.5 text-gray-500 hover:text-white text-xs mb-4 transition-colors"
                  >
                    <ArrowLeft size={13} /> Back to code
                  </button>

                  <div className="text-center mb-5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-xs font-semibold mb-3">
                      <Sparkles size={11} />
                      Email verified!
                    </div>
                    <h2 className="text-base font-bold text-white mb-1">Set up your profile</h2>
                    <p className="text-xs text-gray-400">Just two quick things and you're in.</p>
                  </div>

                  <div className="space-y-3">
                    {/* Display name */}
                    <div className="relative">
                      <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
                      <input
                        autoFocus
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your display name"
                        maxLength={60}
                        className="w-full bg-bg-card border-2 border-bg-border focus:border-purple-500/60 rounded-xl pl-10 pr-4 py-3 text-white text-sm placeholder:text-gray-600 outline-none transition-all"
                      />
                    </div>

                    {/* Username */}
                    <UsernameField
                      value={username}
                      onChange={handleUsernameChange}
                      state={usernameState}
                      message={usernameMsg}
                    />
                  </div>

                  <motion.button
                    whileHover={{ scale: canSaveProfile ? 1.02 : 1 }}
                    whileTap={{ scale: canSaveProfile ? 0.98 : 1 }}
                    onClick={handleSignupSubmit}
                    disabled={!canSaveProfile}
                    className="w-full mt-5 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-50 shadow-glow"
                  >
                    {loading ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <><AtSign size={15} /><span>Create Account</span></>
                    )}
                  </motion.button>

                  <p className="text-[11px] text-gray-600 text-center mt-3">
                    Your @username lets others find and link your account.
                  </p>
                </motion.div>
              )}

            </AnimatePresence>
          </div>
        </motion.div>

        {/* Bottom label */}
        <motion.p
          className="text-center text-[11px] text-gray-700 mt-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
        >
          By continuing, you agree to PayTrack's terms of service.
        </motion.p>
      </div>
    </div>
  );
}
