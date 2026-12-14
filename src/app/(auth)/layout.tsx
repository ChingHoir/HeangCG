import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col items-center px-5 py-10">
      <Logo />
      <main id="main" className="mt-8 w-full max-w-sm rounded-2xl border border-line bg-surface p-6 sm:p-8">
        {children}
      </main>
    </div>
  );
}
