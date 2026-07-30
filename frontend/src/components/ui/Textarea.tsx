import { useId } from "react";

export function Textarea({
  label,
  error,
  ...rest
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] text-secondary mb-1">{label}</label>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`w-full px-3 py-2 bg-surface border rounded-sm text-foreground
          focus:outline-none focus-visible:ring-2 focus-visible:ring-accent
          ${error ? "border-terra" : "border-border focus:border-accent"}`}
        {...rest}
      />
      {error && <p id={`${id}-error`} className="text-terra text-sm mt-1">{error}</p>}
    </div>
  );
}
