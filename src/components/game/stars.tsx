import { cx } from "@/components/ui";

/** 0–3 stars with a text alternative. */
export function Stars({ count, size = "md", className }: { count: number; size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-0.5", className)} role="img" aria-label={`${count} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          aria-hidden
          className={cx(
            size === "sm" && "h-4 w-4",
            size === "md" && "h-6 w-6",
            size === "lg" && "star-pop h-12 w-12 sm:h-14 sm:w-14",
            i < count ? "text-gold drop-shadow-sm" : "text-line",
          )}
          style={size === "lg" ? { animationDelay: `${i * 180}ms` } : undefined}
          fill="currentColor"
        >
          <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
        </svg>
      ))}
    </span>
  );
}
