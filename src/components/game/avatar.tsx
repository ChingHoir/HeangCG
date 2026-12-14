import { cx } from "@/components/ui";
import { initials } from "@/lib/game";

const HUES = [222, 262, 330, 12, 32, 152, 188];

function hueFor(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return HUES[h % HUES.length];
}

/** Coloured initials circle; the colour is stable per name. */
export function Avatar({ name, size = "md", className }: { name: string; size?: "sm" | "md" | "lg" | "xl"; className?: string }) {
  const hue = hueFor(name);
  return (
    <span
      aria-hidden
      className={cx(
        "grid shrink-0 place-items-center rounded-full font-black text-white shadow-sm",
        size === "sm" && "h-8 w-8 text-xs",
        size === "md" && "h-10 w-10 text-sm",
        size === "lg" && "h-14 w-14 text-lg",
        size === "xl" && "h-20 w-20 text-2xl",
        className,
      )}
      style={{ background: `linear-gradient(135deg, hsl(${hue} 75% 58%), hsl(${(hue + 40) % 360} 70% 45%))` }}
    >
      {initials(name)}
    </span>
  );
}
