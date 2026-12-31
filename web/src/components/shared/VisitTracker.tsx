"use client";

import { useEffect } from "react";

const SESSION_KEY = "ufuq_visit_pinged";

/**
 * Records one visit per visitor session without blocking initial render.
 */
export default function VisitTracker() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(SESSION_KEY) === "1") return;
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // sessionStorage may be unavailable; server cookie still deduplicates
    }

    fetch("/api/visits", {
      method: "POST",
      keepalive: true,
    }).catch(() => {
      // ignore network errors silently
    });
  }, []);

  return null;
}
