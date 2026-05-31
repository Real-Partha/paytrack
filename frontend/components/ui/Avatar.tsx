import { getInitials } from "@/lib/utils";
import { cn } from "@/lib/utils";

interface Props {
  name: string;
  color?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

const sizes = {
  xs: "w-6 h-6 text-[9px]",
  sm: "w-7 h-7 text-xs",
  md: "w-9 h-9 text-sm",
  lg: "w-12 h-12 text-base",
  xl: "w-16 h-16 text-xl",
};

export default function Avatar({ name, color = "#7c3aed", size = "md", className }: Props) {
  return (
    <div
      className={cn(
        "rounded-full flex items-center justify-center font-bold flex-shrink-0",
        sizes[size],
        className
      )}
      style={{ backgroundColor: `${color}30`, color, border: `2px solid ${color}40` }}
    >
      {getInitials(name)}
    </div>
  );
}
