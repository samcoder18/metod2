import { Button } from "./Button";

export function Empty({
  text,
  actionLabel,
  onAction,
}: {
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="py-16 text-center">
      <p className="font-cormorant italic text-2xl text-secondary">{text}</p>
      {actionLabel && onAction && (
        <Button variant="ghost" className="mt-6" onClick={onAction}>{actionLabel}</Button>
      )}
    </div>
  );
}
