"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Kbd } from "@/components/kbd";
import { isTyping } from "@/lib/intake";

// Screens come online as build steps land; until then they show disabled, with the key they will answer to.
const screens = [
  { name: "Board", key: "B", href: "/" },
  { name: "Intake", key: "I", href: "/intake" },
  { name: "Orders", key: "O", href: "/orders" },
  { name: "Pick", key: "P", href: "/pick" },
  { name: "Labels", key: "L", href: "/labels" },
  { name: "Agent", key: "A", step: 7 },
] as const;

const tab =
  "flex items-center gap-2 px-3 pt-1 font-semibold whitespace-nowrap md:px-4";

export function ScreenNav() {
  const pathname = usePathname();
  const router = useRouter();

  // Single-letter jumps between screens, ignored while a text field has focus so typing never navigates.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.defaultPrevented ||
        isTyping(e.target)
      )
        return;
      const target = screens.find(
        (s) => "href" in s && s.key === e.key.toUpperCase(),
      );
      if (target && "href" in target) {
        e.preventDefault();
        router.push(target.href);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <nav
      aria-label="Screens"
      className="relative flex min-w-0 overflow-x-auto [mask-image:linear-gradient(to_right,black_80%,transparent)] md:[mask-image:none]"
    >
      {screens.map((s) =>
        "href" in s ? (
          <Link
            key={s.name}
            href={s.href}
            aria-current={pathname === s.href ? "page" : undefined}
            aria-keyshortcuts={s.key}
            className={`${tab} hover:bg-frame aria-[current=page]:border-b-4 aria-[current=page]:border-sign`}
          >
            {s.name}
            <Kbd>{s.key}</Kbd>
          </Link>
        ) : (
          <span
            key={s.name}
            aria-disabled="true"
            className={`${tab} text-muted`}
          >
            {s.name}
            <span className="sr-only">, arrives in build step {s.step}</span>
            <Kbd>{s.key}</Kbd>
          </span>
        ),
      )}
    </nav>
  );
}
