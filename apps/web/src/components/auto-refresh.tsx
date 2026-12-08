"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Re-renders the server components on a timer, so the sign re-signs itself while a board stays open.
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
