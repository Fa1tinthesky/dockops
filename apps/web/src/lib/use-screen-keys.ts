import { useEffect } from "react";
import { isTyping } from "@/lib/intake";

/**
 * A screen's single-key shortcuts, on the window so they work without clicking first. Skipped while a text field
 * has focus, with a modifier held (Ctrl P stays the browser's print), or when something already handled the key.
 */
export function useScreenKeys(onKey: (e: KeyboardEvent) => void) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.defaultPrevented ||
        isTyping(e.target)
      )
        return;
      onKey(e);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
}
