"use client";

/** Formats a timestamp in the viewer's own locale and time zone. */
export function LocalDate({ iso, dateOnly = false }: { iso: string; dateOnly?: boolean }) {
  const date = new Date(iso);
  const text = new Intl.DateTimeFormat(undefined, dateOnly ? { dateStyle: "medium" } : { dateStyle: "medium", timeStyle: "short" }).format(date);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
