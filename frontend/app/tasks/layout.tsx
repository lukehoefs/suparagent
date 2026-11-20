import { Suspense } from "react";
import { AuthGate } from "@/components/AuthGate";
import { PageFallback } from "@/components/shell/PageFallback";
import { AppShell } from "@/components/shell/AppShell";

// The Tasks board sits in the same frame as the /agents and /computers pages: the shared sidebar,
// inside Suspense (AppShell and the board read the query string; static export) and AuthGate.
export default function TasksLayout({ children }: LayoutProps<"/tasks">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <AuthGate fallback={<PageFallback />}>
        <AppShell>{children}</AppShell>
      </AuthGate>
    </Suspense>
  );
}
