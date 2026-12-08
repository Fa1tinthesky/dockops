import type { Metadata } from "next";
import { IntakeClient } from "./intake-client";

export const metadata: Metadata = { title: "Intake · DOCK/OPS" };

export default function IntakePage() {
  return <IntakeClient />;
}
