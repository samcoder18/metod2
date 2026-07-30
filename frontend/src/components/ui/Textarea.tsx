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
        className={`w-full px-3 py-2 bg-surface border rounded-sm text-foreground
          focus:outline-none focus-visible:ring-2 focus-visible:ring-accent
          ${error ? "border-terra" : "border-border focus:border-accent"}`}
        {...rest}
      />
      {error && <p className="text-terra text-sm mt-1">{error}</p>}
    </div>
  );
}
