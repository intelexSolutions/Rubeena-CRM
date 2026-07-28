import { useEffect, useRef } from "react";

/**
 * Hardware / browser "Back" integration for this state-driven SPA.
 *
 * The app navigates by React state (not URL routes), so by default the phone's
 * Back gesture has no history to pop and simply leaves the site. This hook makes
 * Back behave like the in-app Back button: while `active` is true it runs
 * `onBack()` (e.g. close a page or the camera) instead of exiting.
 *
 * It works via a shared LIFO stack of handlers plus a single popstate listener,
 * so multiple nested layers (view → detail page → dialog) compose correctly and
 * Back always unwinds the innermost one first.
 */

type Handler = () => void;

const handlers: Handler[] = [];
let installed = false;
// Number of upcoming popstate events we triggered ourselves (to clean up the
// sentinel entries we pushed) and must therefore ignore.
let ignorePops = 0;

function ensureInstalled() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("popstate", () => {
    if (ignorePops > 0) {
      ignorePops--;
      return;
    }
    const handler = handlers[handlers.length - 1];
    if (handler) {
      handler();
    }
    // No handler registered → let the browser navigate (i.e. exit the app).
  });
}

export function useBackButton(active: boolean, onBack: () => void) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    ensureInstalled();

    let poppedByBack = false;
    const handler = () => {
      poppedByBack = true;
      onBackRef.current();
    };
    handlers.push(handler);
    // Push a sentinel entry so the next Back press has something to pop.
    window.history.pushState({ backGuard: true }, "");

    return () => {
      const i = handlers.lastIndexOf(handler);
      if (i !== -1) handlers.splice(i, 1);
      // Closed via the UI (not the Back gesture): remove the sentinel we added,
      // and ignore the popstate that removal triggers.
      if (!poppedByBack) {
        ignorePops++;
        window.history.back();
      }
    };
  }, [active]);
}
