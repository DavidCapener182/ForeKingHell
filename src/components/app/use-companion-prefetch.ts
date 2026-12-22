"use client";

import { useSyncExternalStore } from "react";

type Connection = EventTarget & { saveData?: boolean; effectiveType?: string };

function connection() {
  return (navigator as Navigator & { connection?: Connection }).connection;
}

function subscribe(notify: () => void) {
  const link = connection();
  link?.addEventListener?.("change", notify);
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  document.addEventListener("visibilitychange", notify);
  return () => {
    link?.removeEventListener?.("change", notify);
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
    document.removeEventListener("visibilitychange", notify);
  };
}

function enabled() {
  const link = connection();
  return (
    !document.hidden &&
    navigator.onLine !== false &&
    !link?.saveData &&
    !link?.effectiveType?.endsWith("2g")
  );
}

/** Warm just the tabs in view. Let Next schedule and deduplicate the requests. */
export function useCompanionPrefetch() {
  return useSyncExternalStore(subscribe, enabled, () => false);
}
