import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string[] | string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const errorText = Array.isArray(error) ? error[0] : error;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {required && <span className="ml-0.5 text-[var(--sem-red)]">*</span>}
      </Label>
      {children}
      {hint && !errorText && (
        <p className="text-xs text-muted-foreground">{hint}</p>
      )}
      {errorText && (
        <p className="text-xs text-[var(--sem-red)]">{errorText}</p>
      )}
    </div>
  );
}
