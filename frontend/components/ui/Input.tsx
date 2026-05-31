import { cn } from "@/lib/utils";
import { forwardRef } from "react";

interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "prefix" | "suffix"> {
  label?: string;
  error?: string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, prefix, suffix, className, ...props }, ref) => {
    return (
      <div className="space-y-1.5">
        {label && (
          <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {prefix && (
            <div className="absolute left-3 text-gray-500 pointer-events-none flex items-center">
              {prefix}
            </div>
          )}
          <input
            ref={ref}
            {...props}
            className={cn(
              "w-full bg-bg-hover border border-bg-border rounded-xl px-4 py-2.5 text-sm text-white",
              "placeholder:text-gray-600 outline-none input-glow",
              "focus:border-purple-500/50 transition-all duration-200",
              prefix && "pl-10",
              suffix && "pr-10",
              error && "border-red-500/50",
              className
            )}
          />
          {suffix && (
            <div className="absolute right-3 text-gray-500 flex items-center">
              {suffix}
            </div>
          )}
        </div>
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
    );
  }
);
Input.displayName = "Input";
export default Input;

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, className, ...props }, ref) => {
    return (
      <div className="space-y-1.5">
        {label && (
          <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          {...props}
          className={cn(
            "w-full bg-bg-hover border border-bg-border rounded-xl px-4 py-2.5 text-sm text-white",
            "placeholder:text-gray-600 outline-none input-glow resize-none",
            "focus:border-purple-500/50 transition-all duration-200",
            error && "border-red-500/50",
            className
          )}
        />
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
    );
  }
);
Textarea.displayName = "Textarea";
