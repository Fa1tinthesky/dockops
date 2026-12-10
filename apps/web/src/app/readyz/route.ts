import { db } from "@/lib/db";
import { log } from "@/lib/log";

// Readiness: can this instance serve API traffic? Unlike /healthz, a dead database makes it 503,
// so Kubernetes (step 9) stops routing to the pod without restarting it.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db().query("select 1");
    return Response.json({ status: "ok" });
  } catch (err) {
    log.warn(
      { err: err instanceof Error ? err.message : String(err) },
      "readiness check failed",
    );
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
