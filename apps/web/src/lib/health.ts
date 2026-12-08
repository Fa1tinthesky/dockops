import { cache } from "react";

export type Service = { name: string; check: string; online: boolean };

async function trackerOnline(): Promise<boolean> {
  const url = process.env.TRACKER_URL ?? "http://localhost:8080";
  try {
    // no-store: render per request, so health reflects now, not build time.
    const res = await fetch(`${url}/healthz`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// cache(): the layout's status bar and the page both ask during one request; the tracker is called once.
export const getServices = cache(async (): Promise<Service[]> => [
  { name: "web", check: "web /healthz", online: true },
  { name: "tracker", check: "tracker /healthz", online: await trackerOnline() },
]);
