"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const transitionTimeoutMs = 12_000;

// The App Router only reports pathname and search changes. An in-page
// jump (including Back from a fragment) has no pending route to wait for.
function routeKey(url: URL) {
  return `${url.pathname}?${url.searchParams.toString()}`;
}

export function CompanionRouteProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentLocation = `${pathname}?${searchParams.toString()}`;
  const [navigation, setNavigation] = useState<{ destination: string; from: string } | null>(null);
  const activeNavigation = navigation?.from === currentLocation ? navigation : null;

  useEffect(() => {
    const startNavigation = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const target =
        event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a") : null;
      if (!target || target.target === "_blank" || target.hasAttribute("download")) return;

      const url = new URL(target.href, window.location.href);
      if (url.origin !== window.location.origin || routeKey(url) === currentLocation) return;
      setNavigation({ destination: `${url.pathname}${url.search}`, from: currentLocation });
    };
    const startHistoryNavigation = () => {
      if (routeKey(new URL(window.location.href)) !== currentLocation) {
        setNavigation({ destination: "previous page", from: currentLocation });
      }
    };

    document.addEventListener("click", startNavigation, true);
    window.addEventListener("popstate", startHistoryNavigation);
    return () => {
      document.removeEventListener("click", startNavigation, true);
      window.removeEventListener("popstate", startHistoryNavigation);
    };
  }, [currentLocation]);

  useEffect(() => {
    if (!activeNavigation) return;
    const timeout = window.setTimeout(() => setNavigation(null), transitionTimeoutMs);
    return () => window.clearTimeout(timeout);
  }, [activeNavigation]);

  if (!activeNavigation) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[90]"
      role="status"
      aria-live="polite"
      aria-label="Loading next companion page"
      data-companion-route-progress
    >
      <span className="companion-route-progress block h-0.5 w-2/5 bg-gradient-to-r from-[#76ba65] via-primary to-[#76ba65]" />
      <span className="sr-only">Loading {activeNavigation.destination}</span>
    </div>
  );
}
