import { useId } from "react";

export function Input({
  label,
  error,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] text-secondary mb-1">{label}</label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`w-full h-12 px-3 bg-surface border rounded-sm text-foreground
          focus:outline-none focus-visible:ring-2 focus-visible:ring-accent
          ${error ? "border-terra" : "border-border focus:border-accent"}`}
        {...rest}
      />
      {error && <p id={`${id}-error`} className="text-terra text-sm mt-1">{error}</p>}
    </div>
  );
}
