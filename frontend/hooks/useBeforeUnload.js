"use client";

import { useEffect } from "react";

// Prompts the browser before closing or reloading the tab while unsaved edits exist.
export function useBeforeUnload(active = false) {
  useEffect(() => {
    if (!active) return undefined;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [active]);
}
