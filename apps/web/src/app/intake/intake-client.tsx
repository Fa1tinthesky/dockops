"use client";

import dynamic from "next/dynamic";

// The intake form keeps its session in browser storage; rendering it only in the browser lets its state
// start from that storage instead of rendering empty on the server and correcting itself after load.
export const IntakeClient = dynamic(
  () => import("./intake").then((m) => m.Intake),
  { ssr: false },
);
