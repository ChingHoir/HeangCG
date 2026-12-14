import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 font-bold tracking-tight">
      <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-sm font-black text-on-brand">
        Q
      </span>
      <span>Quiz Review</span>
    </Link>
  );
}
