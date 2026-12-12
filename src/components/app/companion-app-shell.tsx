"use client";

import type { ReactNode } from "react";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

import { MobileNav, type MobileNavProfile } from "@/components/app/mobile-nav";
import { AppCommandMenu } from "@/components/app/app-command-menu";
import { CompanionRouteProgress } from "@/components/app/companion-route-progress";
import {
  isMobileCompanionHeroRoute,
  isMobileImmersiveRoute,
} from "@/components/app/route-metadata";
import { calculateUserLevel } from "@/lib/achievements/xp";
import { cn } from "@/lib/utils";
import previewStyles from "./companion-preview.module.css";

export function CompanionAppShell({
  children,
  totalXp,
  profile = null,
  isAdmin = false,
}: {
  children: ReactNode;
  totalXp: number;
  profile?: MobileNavProfile;
  isAdmin?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const immersive = isMobileImmersiveRoute(pathname);
  const heroRoute = isMobileCompanionHeroRoute(pathname);
  const level = calculateUserLevel(totalXp);

  useEffect(() => {
    document.body.dataset.mobilePlatform = "apple";
    return () => {
      delete document.body.dataset.mobilePlatform;
    };
  }, []);

  useEffect(() => {
    if (!immersive) {
      delete document.documentElement.dataset.mobileImmersive;
      delete document.body.dataset.mobileImmersive;
      return;
    }

    document.documentElement.dataset.mobileImmersive = "course-twin";
    document.body.dataset.mobileImmersive = "course-twin";

    return () => {
      delete document.documentElement.dataset.mobileImmersive;
      delete document.body.dataset.mobileImmersive;
    };
  }, [immersive]);

  useEffect(() => {
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (connection?.saveData || connection?.effectiveType?.endsWith("2g")) return;
    const timer = window.setTimeout(() => {
      for (const href of ["/today", "/sessions", "/practice", "/play", "/bag"]) {
        if (href !== window.location.pathname) router.prefetch(href);
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [router]);

  return (
    <div
      data-mobile-platform="apple"
      data-app-surface="companion"
      data-golf-area={pathname.split("/")[1]}
      data-mobile-immersive-shell={immersive ? "course-twin" : undefined}
      data-companion-hero-shell={heroRoute ? "true" : undefined}
      className={cn(
        previewStyles.shell,
        "relative flex min-h-dvh min-w-0 flex-1 flex-col overflow-x-clip bg-background",
        // Match the 3.25rem controls row + 12px clearance + one safe-area inset before hydration.
        immersive ? "pt-0" : "pt-[calc(3.25rem+12px+env(safe-area-inset-top,0px))]",
      )}
    >
      <a
        href="#main-content"
        className="sr-only fixed left-3 top-3 z-[100] rounded-md bg-background px-3 py-2 text-sm font-semibold text-foreground shadow-sm ring-2 ring-ring focus:not-sr-only"
      >
        Skip to content
      </a>
      {immersive ? null : (
        <MobileNav
          pathname={pathname}
          totalXp={totalXp}
          level={level.level}
          profile={profile}
          isAdmin={isAdmin}
        />
      )}
      <AppCommandMenu isAdmin={isAdmin} />
      <CompanionRouteProgress />
      {children}
    </div>
  );
}
