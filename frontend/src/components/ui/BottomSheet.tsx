export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40">
      <div
        data-testid="sheet-overlay"
        className="absolute inset-0 bg-black/60 transition-opacity duration-300"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-label={title}
        className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border
          rounded-t-lg p-5 pb-8 max-h-[85vh] overflow-y-auto
          transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
      >
        <div className="w-10 h-1 bg-border rounded-full mx-auto mb-4" />
        <h2 className="font-tenor text-xl mb-4">{title}</h2>
        {children}
      </div>
    </div>
  );
}
