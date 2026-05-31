import { cn } from "@/lib/utils";

interface Props extends React.HTMLAttributes<HTMLDivElement> {
  glow?: boolean;
  gradient?: boolean;
}

export default function GlassCard({ className, glow, gradient, children, ...props }: Props) {
  return (
    <div
      {...props}
      className={cn(
        "glass rounded-2xl p-6 transition-all duration-300",
        glow && "hover:shadow-glow",
        gradient && "gradient-border",
        className
      )}
    >
      {children}
    </div>
  );
}
