type Variant = "primary" | "ghost" | "danger-ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-on-accent uppercase text-xs tracking-[0.18em] hover:bg-accent-deep",
  ghost: "border border-border text-foreground hover:border-accent",
  "danger-ghost": "border border-border text-terra hover:border-terra",
};

export function Button({
  variant = "primary",
  loading = false,
  className = "",
  disabled,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
}) {
  return (
    <button
      className={`h-12 px-5 rounded-sm transition-colors duration-150 ease-out
        disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      disabled={loading || disabled}
      {...rest}
    >
      {loading ? "…" : children}
    </button>
  );
}
