"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Kbd } from "@/components/kbd";
import { isTyping } from "@/lib/intake";

const screens = [
  { name: "Board", key: "B", href: "/" },
  { name: "Intake", key: "I", href: "/intake" },
  { name: "Orders", key: "O", href: "/orders" },
  { name: "Pick", key: "P", href: "/pick" },
  { name: "Labels", key: "L", href: "/labels" },
  { name: "Agent", key: "A", href: "/agent" },
] as const;

const tab =
  "flex items-center gap-2 px-3 pt-1 font-semibold whitespace-nowrap md:px-4";

export function ScreenNav() {
  const pathname = usePathname();
  const router = useRouter();
  const currentTab = useRef<HTMLAnchorElement>(null);

  // On a phone the strip scrolls sideways: bring the current tab and its marker into view.
  useEffect(() => {
    currentTab.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  // Single-letter jumps between screens, ignored while a text field has focus so typing never navigates.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat || // a held letter jumps once; its repeats must not reach the next screen's keys
        e.defaultPrevented ||
        isTyping(e.target)
      )
        return;
      const target = screens.find((s) => s.key === e.key.toUpperCase());
      // The current screen's own letter is left to that screen (A approves on Agent).
      if (target && target.href !== pathname) {
        e.preventDefault();
        router.push(target.href);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, pathname]);

  return (
    <nav
      aria-label="Screens"
      className="relative flex min-w-0 overflow-x-auto pr-14 [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_80%,transparent)] md:pr-0 md:[mask-image:none]"
    >
      {screens.map((s) => (
        <Link
          key={s.name}
          href={s.href}
          ref={pathname === s.href ? currentTab : undefined}
          aria-current={pathname === s.href ? "page" : undefined}
          aria-keyshortcuts={s.key}
          className={`${tab} hover:bg-frame aria-[current=page]:border-b-4 aria-[current=page]:border-sign`}
        >
          {s.name}
          <Kbd>{s.key}</Kbd>
        </Link>
      ))}
    </nav>
  );
}
