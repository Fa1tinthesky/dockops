import type { SignPart } from "@/lib/intake";

/** Codes and key names inside a Hind sentence (DESIGN.md: The Code Is Mono Rule). */
export const Mono = ({ children }: { children: React.ReactNode }) => (
  <span className="font-mono text-[0.9em] font-semibold whitespace-nowrap [word-spacing:-0.3em]">
    {children}
  </span>
);

export const signText = (parts: SignPart[]) =>
  parts.map((p, i) =>
    typeof p === "string" ? p : <Mono key={i}>{p.code}</Mono>,
  );
