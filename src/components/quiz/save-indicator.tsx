import type { SaveStatus } from "./use-autosave";

const labels: Record<SaveStatus, { text: string; className: string }> = {
  idle: { text: "Progress saves automatically", className: "text-muted" },
  saving: { text: "Saving…", className: "text-muted" },
  saved: { text: "All answers saved", className: "text-good" },
  retrying: { text: "Couldn't save — retrying…", className: "text-warn" },
  offline: { text: "You're offline — answers will save when you reconnect", className: "text-warn" },
  locked: { text: "This quiz was finished in another window", className: "text-bad" },
};

export function SaveIndicator({ status }: { status: SaveStatus }) {
  const { text, className } = labels[status];
  return (
    <p role="status" aria-live="polite" className={`flex items-center gap-1.5 text-sm font-medium ${className}`}>
      <span aria-hidden className="inline-block h-2 w-2 rounded-full bg-current" />
      {text}
    </p>
  );
}
