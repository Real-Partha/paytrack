import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

interface Props extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "danger" | "ghost" | "outline";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: React.ReactNode;
}

const variants = {
  primary: "bg-gradient-to-r from-purple-600 to-pink-600 text-white hover:opacity-90 shadow-glow-sm",
  secondary: "bg-bg-hover text-white hover:bg-bg-card border border-bg-border",
  danger: "bg-gradient-to-r from-red-600 to-rose-600 text-white hover:opacity-90",
  ghost: "text-gray-400 hover:text-white hover:bg-bg-hover",
  outline: "border border-purple-500/40 text-purple-300 hover:bg-purple-500/10",
};

const sizes = {
  sm: "px-3 py-1.5 text-xs rounded-lg",
  md: "px-4 py-2.5 text-sm rounded-xl",
  lg: "px-6 py-3 text-base rounded-xl",
};

export default function Button({
  variant = "primary", size = "md", loading, icon, children, className, disabled, ...props
}: Props) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-medium transition-all duration-200",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className
      )}
    >
      {loading ? <Loader2 size={14} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}
