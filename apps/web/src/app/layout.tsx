import type { Metadata } from "next";
import Link from "next/link";
import { Hind, JetBrains_Mono } from "next/font/google";
import { Kbd } from "@/components/kbd";
import { getServices } from "@/lib/health";
import "./globals.css";

// next/font downloads these at build time and serves them from our own origin.
const hind = Hind({
  weight: ["400", "600", "700"],
  subsets: ["latin", "latin-ext"],
  variable: "--font-hind",
});
const jetbrains = JetBrains_Mono({
  subsets: ["latin", "latin-ext"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "DOCK/OPS",
  description: "Warehouse console for a small used-book seller",
};

// Screens come online as build steps land; until then they show disabled, with the key they will answer to.
const screens = [
  { name: "Intake", key: "I", step: 4 },
  { name: "Orders", key: "O", step: 5 },
  { name: "Pick", key: "P", step: 5 },
  { name: "Labels", key: "L", step: 5 },
  { name: "Agent", key: "A", step: 7 },
];

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const services = await getServices();

  return (
    <html lang="en" className={`${hind.variable} ${jetbrains.variable}`}>
      <body className="flex min-h-dvh flex-col bg-white font-sans text-ink antialiased">
        <header
          data-surface="dark"
          className="flex h-13 shrink-0 items-stretch gap-6 bg-ink px-4 text-white md:gap-8 md:px-6"
        >
          <Link
            href="/"
            className="flex items-center text-lg font-bold tracking-wide"
          >
            DOCK/OPS
          </Link>
          <nav
            aria-label="Screens"
            className="relative flex min-w-0 overflow-x-auto [mask-image:linear-gradient(to_right,black_80%,transparent)] md:[mask-image:none]"
          >
            <Link
              href="/"
              aria-current="page"
              className="flex items-center border-b-4 border-sign px-3 pt-1 font-semibold md:px-4"
            >
              Board
            </Link>
            {screens.map((s) => (
              <span
                key={s.name}
                aria-disabled="true"
                className="flex items-center gap-2 px-3 pt-1 font-semibold whitespace-nowrap text-muted md:px-4"
              >
                {s.name}
                <span className="sr-only">
                  , arrives in build step {s.step}
                </span>
                <span className="hidden md:inline">
                  <Kbd>{s.key}</Kbd>
                </span>
              </span>
            ))}
          </nav>
        </header>
        <main className="flex-1">{children}</main>
        <footer
          data-surface="dark"
          className="sticky bottom-0 flex h-8 shrink-0 items-center gap-6 bg-ink px-4 text-sm text-muted md:px-6"
        >
          <span className="hidden md:inline">
            <Kbd>Tab</Kbd> next
          </span>
          <span className="hidden md:inline">
            <Kbd>Shift</Kbd> <Kbd>Tab</Kbd> back
          </span>
          <ul
            aria-label="Service health"
            className="ml-auto flex gap-4 font-mono"
          >
            {services.map((s) => (
              <li key={s.name}>
                {s.name}{" "}
                {s.online ? (
                  "ok"
                ) : (
                  <span className="bg-alert px-1.5 font-bold text-white">
                    offline
                  </span>
                )}
              </li>
            ))}
          </ul>
          <span className="font-mono">dockops 0.1.0</span>
        </footer>
      </body>
    </html>
  );
}
