import { AutoRefresh } from "@/components/auto-refresh";
import { SignBand } from "@/components/sign-band";
import { getServices } from "@/lib/health";

export default async function Board() {
  const services = await getServices();
  const down = services.filter((s) => !s.online).length;

  return (
    <>
      {/* shortcut: only the Board refreshes itself; move AutoRefresh to the layout once other screens need live status. */}
      <AutoRefresh seconds={10} />
      {down > 0 ? (
        <SignBand
          icon="alert"
          message="Tracker is offline"
          detail={
            <>
              Start the stack with{" "}
              <code className="font-mono text-[0.9em] font-semibold [word-spacing:-0.3em]">
                make up
              </code>
              , or{" "}
              <code className="font-mono text-[0.9em] font-semibold [word-spacing:-0.3em]">
                make dev
              </code>{" "}
              to run it locally.
            </>
          }
          figure={String(down)}
          figureLabel={down === 1 ? "service down" : "services down"}
        />
      ) : (
        <SignBand
          icon="arrow"
          message="Console is up"
          detail="Intake, orders, pick list, labels and the ops agent come online in the next build steps."
          figure="1/12"
          figureLabel="build step"
        />
      )}
      <section
        aria-labelledby="services-heading"
        className="px-6 py-10 md:px-10"
      >
        <h2 id="services-heading" className="text-2xl font-bold">
          Services
        </h2>
        <table className="mt-4 w-full max-w-4xl border-collapse text-left">
          <thead>
            <tr className="border-b-2 border-ink text-sm tracking-wider uppercase">
              <th className="py-2 pr-4 font-semibold">Service</th>
              <th className="py-2 pr-4 font-semibold">Health check</th>
              <th className="py-2 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {services.map((s) => (
              <tr key={s.name} className="border-b border-well">
                <td className="py-3 pr-4 font-semibold capitalize">{s.name}</td>
                <td className="py-3 pr-4 font-mono text-sm">{s.check}</td>
                <td className="py-3">
                  {s.online ? (
                    "Online"
                  ) : (
                    <span className="font-bold text-alert">Offline</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
