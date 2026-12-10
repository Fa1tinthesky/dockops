"use client";

import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { Kbd } from "@/components/kbd";

type Hint = { keys: string[]; label: string; range?: boolean };

// The status bar teaches the keys of the screen in front of you.
const hints: Record<string, Hint[]> = {
  "/": [
    { keys: ["Tab"], label: "next" },
    { keys: ["Shift", "Tab"], label: "back" },
  ],
  "/intake": [
    { keys: ["1", "4"], label: "grade", range: true },
    { keys: ["Enter"], label: "save" },
    { keys: ["Esc"], label: "clear" },
    { keys: ["N"], label: "no ISBN" },
    { keys: ["C"], label: "camera" },
    { keys: ["Ctrl", "Z"], label: "withdraw last" },
  ],
  "/orders": [
    { keys: ["↑", "↓"], label: "order" },
    { keys: ["1", "8"], label: "status", range: true },
    { keys: ["Enter"], label: "next step" },
    { keys: ["X"], label: "exception" },
  ],
  "/pick": [
    { keys: ["↑", "↓"], label: "copy" },
    { keys: ["Space"], label: "in the tote" },
    { keys: ["Ctrl", "P"], label: "print" },
  ],
  "/labels": [
    { keys: ["↑", "↓"], label: "order" },
    { keys: ["1", "5"], label: "courier", range: true },
    { keys: ["Enter"], label: "print label" },
    { keys: ["S"], label: "shipped" },
  ],
  "/agent": [
    { keys: ["↑", "↓"], label: "proposal" },
    { keys: ["A"], label: "approve" },
    { keys: ["R"], label: "reject" },
    { keys: ["/"], label: "ask" },
  ],
};

export function StatusHints() {
  const pathname = usePathname();
  return (
    <ul
      aria-label="Keyboard shortcuts"
      className="hidden gap-6 whitespace-nowrap lg:flex"
    >
      {(hints[pathname] ?? []).map((h) => (
        <li key={h.label}>
          {h.keys.map((k, i) => (
            <Fragment key={k}>
              {i > 0 && (h.range ? "–" : " ")}
              <Kbd>{k}</Kbd>
            </Fragment>
          ))}{" "}
          {h.label}
        </li>
      ))}
    </ul>
  );
}
