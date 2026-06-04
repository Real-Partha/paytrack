import { useEffect, useRef, useState, useCallback } from "react";
import { Camera, Check, X, Loader2, User, AtSign, Palette, ShieldCheck, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { authApi } from "@/lib/api";
import toast from "react-hot-toast";

const COLORS = [
  "#7c3aed", "#ec4899", "#06b6d4", "#10b981",
  "#f59e0b", "#ef4444", "#3b82f6", "#f97316",
  "#8b5cf6", "#14b8a6", "#84cc16", "#6366f1",
];

type CheckState = "idle" | "checking" | "available" | "taken" | "invalid";

function AvatarDisplay({
  user,
  size = 96,
}: {
  user: { display_name: string; avatar_url: string | null; avatar_color: string };
  size?: number;
}) {
  if (user.avatar_url) {
    return (
      <img
        src={user.avatar_url}
        alt={user.display_name}
        className="rounded-full object-cover"
        style={{ width: size, height: size }}
        referrerPolicy="no-referrer"
      />
    );
  }
  const initials = user.display_name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div
      className="rounded-full flex items-center justify-center font-bold text-white"
      style={{ width: size, height: size, backgroundColor: user.avatar_color, fontSize: size * 0.35 }}
    >
      {initials}
    </div>
  );
}

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [avatarColor, setAvatarColor] = useState(user?.avatar_color ?? "#7c3aed");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url ?? null);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [usernameCheck, setUsernameCheck] = useState<CheckState>("idle");
  const [usernameMsg, setUsernameMsg] = useState("");

  // Sync from auth context on load
  useEffect(() => {
    if (user) {
      setDisplayName(user.display_name);
      setUsername(user.username);
      setAvatarColor(user.avatar_color);
      setAvatarUrl(user.avatar_url);
    }
  }, [user]);

  const checkUsername = useCallback((val: string) => {
    if (!val || val === user?.username) {
      setUsernameCheck("idle");
      setUsernameMsg("");
      return;
    }
    if (!/^[a-z0-9_]{3,30}$/.test(val)) {
      setUsernameCheck("invalid");
      setUsernameMsg("3–30 chars: lowercase letters, digits, underscores");
      return;
    }
    setUsernameCheck("checking");
    setUsernameMsg("Checking availability…");
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await authApi.checkUsername(val);
        if (res.available) {
          setUsernameCheck("available");
          setUsernameMsg("Available!");
        } else {
          setUsernameCheck("taken");
          setUsernameMsg("Already taken");
        }
      } catch {
        setUsernameCheck("idle");
        setUsernameMsg("");
      }
    }, 1000);
  }, [user?.username]);

  function handleUsernameChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "");
    setUsername(val);
    checkUsername(val);
  }

  async function handleAvatarClick() {
    fileInputRef.current?.click();
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const updated = await authApi.uploadAvatar(file);
      setAvatarUrl(updated.avatar_url);
      updateUser(updated);
      toast.success("Profile photo updated!");
    } catch {
      toast.error("Failed to upload photo. Cloudinary must be configured.");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const hasChanges =
    displayName.trim() !== user?.display_name ||
    (username !== user?.username && usernameCheck === "available") ||
    avatarColor !== user?.avatar_color;

  const canSave =
    hasChanges &&
    displayName.trim().length > 0 &&
    (username === user?.username || usernameCheck === "available");

  async function handleSave() {
    if (!canSave) return;
    setSavingProfile(true);
    try {
      const payload: { display_name?: string; username?: string; avatar_color?: string } = {};
      if (displayName.trim() !== user?.display_name) payload.display_name = displayName.trim();
      if (username !== user?.username && usernameCheck === "available") payload.username = username;
      if (avatarColor !== user?.avatar_color) payload.avatar_color = avatarColor;
      const updated = await authApi.updateProfile(payload);
      updateUser(updated);
      setUsernameCheck("idle");
      setUsernameMsg("");
      toast.success("Profile saved!");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(msg || "Failed to save profile");
    } finally {
      setSavingProfile(false);
    }
  }

  if (!user) return null;

  const previewUser = { display_name: displayName || user.display_name, avatar_url: avatarUrl, avatar_color: avatarColor };

  return (
    <div className="p-6 lg:p-8 max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Profile</h1>
        <p className="text-sm text-gray-400 mt-1">Manage your account settings and appearance</p>
      </div>

      {/* Avatar card */}
      <div className="bg-bg-secondary border border-bg-border rounded-2xl p-6 mb-4 relative overflow-hidden">
        {/* Subtle glow */}
        <div
          className="absolute inset-0 opacity-5 pointer-events-none"
          style={{ background: `radial-gradient(ellipse at top left, ${avatarColor}, transparent 70%)` }}
        />

        <div className="relative flex flex-col sm:flex-row items-center gap-6">
          {/* Avatar with upload overlay */}
          <div className="relative flex-shrink-0 group">
            <div className="relative">
              <AvatarDisplay user={previewUser} size={96} />
              {uploadingAvatar && (
                <div className="absolute inset-0 rounded-full bg-black/60 flex items-center justify-center">
                  <Loader2 size={24} className="text-white animate-spin" />
                </div>
              )}
            </div>
            <button
              onClick={handleAvatarClick}
              disabled={uploadingAvatar}
              className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-purple-600 hover:bg-purple-500 border-2 border-bg-secondary flex items-center justify-center transition-all shadow-lg group-hover:scale-110"
            >
              <Camera size={14} className="text-white" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          <div className="flex-1 text-center sm:text-left">
            <p className="text-xl font-bold text-white">{previewUser.display_name}</p>
            <p className="text-sm text-purple-400 font-medium">@{username || user.username}</p>
            <p className="text-xs text-gray-500 mt-1">{user.email}</p>
            <div className="flex items-center gap-1.5 mt-2 justify-center sm:justify-start">
              <ShieldCheck size={13} className="text-emerald-400" />
              <span className="text-xs text-emerald-400 font-medium">Verified account</span>
            </div>
          </div>
        </div>
      </div>

      {/* Display Name */}
      <div className="bg-bg-secondary border border-bg-border rounded-2xl p-6 mb-4">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-7 h-7 rounded-lg bg-purple-500/20 flex items-center justify-center">
            <User size={14} className="text-purple-400" />
          </div>
          <h2 className="text-sm font-semibold text-white">Display Name</h2>
        </div>
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Your display name"
          maxLength={60}
          className="w-full bg-bg-hover border border-bg-border rounded-xl px-4 py-3 text-white text-sm placeholder:text-gray-600 outline-none focus:border-purple-500/50 transition-colors"
        />
        <p className="text-xs text-gray-600 mt-2">This is shown to others throughout the app.</p>
      </div>

      {/* Username */}
      <div className="bg-bg-secondary border border-bg-border rounded-2xl p-6 mb-4">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-7 h-7 rounded-lg bg-cyan-500/20 flex items-center justify-center">
            <AtSign size={14} className="text-cyan-400" />
          </div>
          <h2 className="text-sm font-semibold text-white">Username</h2>
        </div>
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 text-sm font-medium">@</span>
          <input
            value={username}
            onChange={handleUsernameChange}
            placeholder="your_username"
            maxLength={30}
            className={cn(
              "w-full bg-bg-hover border rounded-xl pl-8 pr-10 py-3 text-white text-sm placeholder:text-gray-600 outline-none transition-colors",
              usernameCheck === "available" && "border-emerald-500/50",
              usernameCheck === "taken" && "border-red-500/50",
              usernameCheck === "invalid" && "border-orange-500/50",
              usernameCheck === "idle" || usernameCheck === "checking" ? "border-bg-border focus:border-purple-500/50" : "",
            )}
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            {usernameCheck === "checking" && <Loader2 size={16} className="text-gray-400 animate-spin" />}
            {usernameCheck === "available" && <Check size={16} className="text-emerald-400" />}
            {usernameCheck === "taken" && <X size={16} className="text-red-400" />}
            {usernameCheck === "invalid" && <X size={16} className="text-orange-400" />}
          </div>
        </div>
        {usernameMsg && (
          <p className={cn(
            "text-xs mt-2 transition-all",
            usernameCheck === "available" && "text-emerald-400",
            usernameCheck === "taken" && "text-red-400",
            usernameCheck === "invalid" && "text-orange-400",
            usernameCheck === "checking" && "text-gray-400",
          )}>
            {usernameMsg}
          </p>
        )}
        <p className="text-xs text-gray-600 mt-2">
          Others use your @username to find and link your account. Lowercase letters, digits, underscores only.
        </p>
      </div>

      {/* Avatar Color */}
      <div className="bg-bg-secondary border border-bg-border rounded-2xl p-6 mb-6">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-7 h-7 rounded-lg bg-pink-500/20 flex items-center justify-center">
            <Palette size={14} className="text-pink-400" />
          </div>
          <h2 className="text-sm font-semibold text-white">Avatar Color</h2>
          <span className="text-xs text-gray-500 ml-1">(used when no photo is set)</span>
        </div>
        <div className="flex flex-wrap gap-3">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setAvatarColor(c)}
              className="relative w-9 h-9 rounded-full transition-all hover:scale-110"
              style={{ backgroundColor: c }}
            >
              {avatarColor === c && (
                <span className="absolute inset-0 flex items-center justify-center">
                  <Check size={14} className="text-white drop-shadow" />
                </span>
              )}
              {avatarColor === c && (
                <span
                  className="absolute inset-0 rounded-full ring-2 ring-offset-2 ring-offset-bg-secondary"
                  style={{ ringColor: c } as React.CSSProperties}
                />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Show Nicknames Toggle */}
      <div className="bg-bg-secondary border border-bg-border rounded-2xl p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-amber-500/20 flex items-center justify-center">
              <Tag size={14} className="text-amber-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Show Nicknames</h2>
              <p className="text-xs text-gray-500 mt-0.5">Display your personal nicknames instead of real names</p>
            </div>
          </div>
          <button
            onClick={async () => {
              const updated = await authApi.updateProfile({ show_nickname: !user.show_nickname });
              updateUser(updated);
              toast.success(updated.show_nickname ? "Nicknames enabled" : "Nicknames disabled");
            }}
            className={cn(
              "relative w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none",
              user.show_nickname ? "bg-amber-500" : "bg-bg-hover border border-bg-border"
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200",
                user.show_nickname ? "translate-x-5" : "translate-x-0"
              )}
            />
          </button>
        </div>
      </div>

      {/* Save button */}
      <button
        onClick={handleSave}
        disabled={!canSave || savingProfile}
        className={cn(
          "w-full py-3.5 rounded-2xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
          canSave && !savingProfile
            ? "bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-glow cursor-pointer"
            : "bg-bg-secondary border border-bg-border text-gray-600 cursor-not-allowed"
        )}
      >
        {savingProfile ? (
          <><Loader2 size={16} className="animate-spin" /> Saving…</>
        ) : (
          <><Check size={16} /> Save Changes</>
        )}
      </button>
    </div>
  );
}
