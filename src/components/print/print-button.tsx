"use client";

import { Button } from "@/components/ui";

/** Opens the browser's print dialog, where students pick "Save as PDF". */
export function PrintButton({ children = "Download PDF" }: { children?: React.ReactNode }) {
  return (
    <Button type="button" onClick={() => window.print()}>
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
        <path d="M10 2a1 1 0 0 1 1 1v7.59l2.3-2.3a1 1 0 1 1 1.4 1.42l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.42L9 10.6V3a1 1 0 0 1 1-1ZM4 15a1 1 0 0 1 1 1v1h10v-1a1 1 0 1 1 2 0v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1Z" />
      </svg>
      {children}
    </Button>
  );
}
