import { Suspense } from "react";
import { AppNav, AppNavFallback } from "@/components/app-nav";
import { Logo } from "@/components/logo";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b print:hidden border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
          <Logo href="/dashboard" />
          <Suspense fallback={<AppNavFallback />}>
            <AppNav />
          </Suspense>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 print:max-w-none print:p-0">
        {children}
      </main>
    </div>
  );
}
