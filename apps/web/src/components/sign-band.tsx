type SignBandProps = {
  icon: "arrow" | "alert";
  message: React.ReactNode;
  detail: React.ReactNode;
  figure: string;
  figureLabel: string;
  /** Set when the figure is a code (an order ID, a shelf), which DESIGN.md sets in mono. */
  figureMono?: boolean;
};

// Authored pictograms: one stroke weight, square caps, drawn on the black inset like airport sign plates.
const pictograms = {
  arrow: <path d="M3 12h16M12 5l7 7-7 7" />,
  alert: <path d="M12 3v12M12 19v2" />,
};

// The one yellow element per screen: it names the single next action. Changes are hard cuts, never animated.
export function SignBand({
  icon,
  message,
  detail,
  figure,
  figureLabel,
  figureMono = false,
}: SignBandProps) {
  return (
    <section
      aria-label="Next action"
      aria-live="polite"
      className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-4 bg-sign px-6 py-6 text-ink md:grid-cols-[auto_1fr_auto] md:gap-x-10 md:px-10 md:py-8"
    >
      <span
        aria-hidden="true"
        className="grid size-16 place-items-center bg-ink text-white md:size-28"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-10 md:size-16"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="square"
        >
          {pictograms[icon]}
        </svg>
      </span>
      <div>
        <h1 className="text-3xl leading-tight font-bold text-balance md:text-[2.75rem]">
          {message}
        </h1>
        <p className="mt-1 text-lg font-semibold md:mt-2 md:text-xl">
          {detail}
        </p>
      </div>
      <p className="col-span-2 leading-none font-bold md:col-span-1 md:text-right">
        <span
          className={`block tabular-nums ${figureMono ? "font-mono text-5xl md:text-7xl" : "text-6xl md:text-8xl"}`}
        >
          {figure}
        </span>
        <span className="text-base font-semibold md:text-lg">
          {figureLabel}
        </span>
      </p>
    </section>
  );
}
