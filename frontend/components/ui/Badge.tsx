import { cn } from "@/lib/utils";

interface Props {
  children: React.ReactNode;
  color?: string;
  className?: string;
  dot?: boolean;
}

export default function Badge({ children, color, className, dot }: Props) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium",
        className
      )}
      style={
        color
          ? {
              backgroundColor: `${color}20`,
              color: color,
              border: `1px solid ${color}30`,
            }
          : undefined
      }
    >
      {dot && (
        <span
          className="w-1.5 h-1.5 rounded-full"
          style={color ? { backgroundColor: color } : undefined}
        />
      )}
      {children}
    </span>
  );
}
