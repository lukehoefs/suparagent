import { Suspense } from "react";
import { AuthGate } from "@/components/AuthGate";
import { PageFallback } from "@/components/shell/PageFallback";
import { ChatApp } from "@/components/chat/ChatApp";

export const metadata = {
  title: "Chat · lukethomas",
};

// The open conversation is a query string (/chat?thread=3), not a route
// segment, so the page also works as a static export. useSearchParams needs
// the Suspense boundary for that.
export default function ChatPage() {
  return (
    <Suspense fallback={<PageFallback kind="chat" />}>
      <AuthGate fallback={<PageFallback kind="chat" />}>
        <ChatApp />
      </AuthGate>
    </Suspense>
  );
}
