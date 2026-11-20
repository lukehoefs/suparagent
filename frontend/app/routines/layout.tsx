import { Suspense } from "react";
import { AuthGate } from "@/components/AuthGate";
import { PageFallback } from "@/components/shell/PageFallback";
import { AppShell } from "@/components/shell/AppShell";

// The Routines page sits in the same frame as the /agents and /computers pages: the shared
// sidebar, inside Suspense (AppShell and the page read the query string; static export) and AuthGate.
export default function RoutinesLayout({ children }: LayoutProps<"/routines">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <AuthGate fallback={<PageFallback />}>
        <AppShell>{children}</AppShell>
      </AuthGate>
    </Suspense>
  );
}
