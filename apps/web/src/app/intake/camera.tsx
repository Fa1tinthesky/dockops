"use client";

import type { IScannerControls } from "@zxing/browser";
import { useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/kbd";
import { toIsbn13 } from "@/lib/isbn";

/** Camera fallback for when no USB scanner is at hand. Calls onScan once with the first valid ISBN it reads. */
export function Camera({
  onScan,
  onClose,
}: {
  onScan: (isbn: string) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let controls: IScannerControls | undefined;
    let cancelled = false;
    (async () => {
      try {
        // Loaded on first use: the scanner library is only needed when the camera is actually opened.
        const { BrowserMultiFormatReader, BarcodeFormat } =
          await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        reader.possibleFormats = [BarcodeFormat.EAN_13]; // book barcodes only: faster, fewer misreads
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: "environment" } },
          video.current ?? undefined,
          (result) => {
            const isbn = result && toIsbn13(result.getText());
            if (isbn && !cancelled) {
              cancelled = true;
              controls?.stop();
              onScan(isbn);
            }
          },
        );
        if (cancelled) controls.stop();
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        setError(
          name === "NotAllowedError"
            ? "The browser refused camera access. Allow it in the site settings, or type the ISBN."
            : name === "NotFoundError"
              ? "No camera found on this device. Type the ISBN instead."
              : "The camera could not start. Type the ISBN instead.",
        );
      }
    })();
    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, [onScan]);

  return (
    <section aria-labelledby="camera-heading" className="border-3 border-ink">
      <div
        data-surface="dark"
        className="flex items-center justify-between gap-4 bg-ink px-4 py-3 text-white md:px-6"
      >
        <h2 id="camera-heading" className="text-xl font-bold">
          Camera scan
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-2 font-semibold hover:bg-frame"
        >
          Close <Kbd>Esc</Kbd>
        </button>
      </div>
      {error ? (
        <p role="alert" className="p-6 text-lg font-bold text-alert">
          {error}
        </p>
      ) : (
        <>
          <video
            ref={video}
            muted
            playsInline
            className="aspect-[4/3] w-full bg-ink object-cover"
          />
          <p className="p-4 text-lg font-semibold md:px-6">
            Hold the barcode on the back cover steady in the frame.
          </p>
        </>
      )}
    </section>
  );
}
