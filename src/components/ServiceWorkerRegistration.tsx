"use client";

import { useEffect } from "react";

/**
 * Registers the PWA service worker when supported by the browser.
 */
export default function ServiceWorkerRegistration() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Ignore registration errors on unsupported origins (e.g. non-HTTPS LAN IPs).
    });
  }, []);

  return null;
}
