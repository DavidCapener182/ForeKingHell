"use client";

import Link from "next/link";
import { useCompanionPrefetch } from "./use-companion-prefetch";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  LogOut,
  Monitor,
  MoreHorizontal,
  Plus,
  Search,
  X,
} from "lucide-react";
import { NotificationCentre } from "@/components/app/workbench/notification-centre";

import {
  buildMobileMoreGroups,
  mobilePageTitle,
  mobilePrimaryItems,
  type AppNavGroup,
} from "@/components/app/nav-items";
import { AppSurfaceLink } from "@/components/app/app-surface-link";
import { appSurfaceHref } from "@/lib/app-surface-navigation";
import { AppEmptyState } from "@/components/app/app-empty-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item";
import { purgePrivateClientData } from "@/lib/service-worker-cache";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { BRAND_NAME } from "@/lib/brand";
import { useMobileNavigationViewport } from "./use-mobile-navigation-viewport";
import { isSettingsSection, settingsSections } from "@/lib/settings-sections";
import { isMobileCompanionHeroRoute, mobileBackNavigation } from "@/components/app/route-metadata";
import previewStyles from "./companion-preview.module.css";

export type MobileNavProfile = {
  displayName: string;
  username: string;
  avatarUrl: string | null;
} | null;

type MobileNavProps = {
  pathname: string;
  totalXp: number;
  level: number;
  profile: MobileNavProfile;
  isAdmin?: boolean;
};

const xpFormatter = new Intl.NumberFormat("en-GB");

const frequentTools = ["/practice", "/rounds", "/course-twins", "/profile"];

export function MobileNav({
  pathname: rawPathname,
  totalXp,
  level,
  profile,
  isAdmin = false,
}: MobileNavProps) {
  // Next's internal companion rewrite can be visible to server rendering while
  // the browser keeps the public route. Use the public path for labels and tabs.
  const pathname = rawPathname.replace(/^\/companion-runtime(?=\/)/, "");
  const params = useSearchParams();
  const prefetch = useCompanionPrefetch();
  const savedPlanId = pathname === "/practice" ? params.get("planId") : null;
  const requestedSettingsSection = pathname === "/settings" ? params.get("section") : null;
  const settingsSection = isSettingsSection(requestedSettingsSection)
    ? requestedSettingsSection
    : null;
  const profileLabel = profile?.displayName || profile?.username || "Profile";
  const routeTitle = settingsSection
    ? settingsSections.find((section) => section.value === settingsSection)!.label
    : savedPlanId
      ? "Practice plan"
      : mobilePageTitle(pathname);
  const heroRoute = isMobileCompanionHeroRoute(pathname);
  const backNavigation = useMemo(
    () =>
      settingsSection
        ? { href: "/settings", label: "Settings" }
        : savedPlanId
          ? { href: "/practice", label: "Practice" }
          : mobileBackNavigation(pathname),
    [pathname, savedPlanId, settingsSection],
  );
  const groups = useMemo(() => buildMobileMoreGroups(isAdmin), [isAdmin]);
  const shortcuts = useMemo(() => {
    const items = groups.flatMap((group) => group.items);
    return frequentTools.flatMap((href) => items.filter((item) => item.href === href));
  }, [groups]);
  const [query, setQuery] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setHydrated(true), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const moreCloseRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const search = params.toString();
  const location = `${pathname}${search ? `?${search}` : ""}`;
  const { compactTitle, compactTitleVisible, prepareNavigation } =
    useMobileNavigationViewport(location);
  const pageTitle =
    backNavigation && !settingsSection && !savedPlanId ? compactTitle || routeTitle : routeTitle;
  const normalizedQuery = query.trim().toLowerCase();
  const filteredGroups = useMemo(() => {
    if (!normalizedQuery) {
      return groups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => !frequentTools.includes(item.href)),
        }))
        .filter((group) => group.items.length > 0);
    }

    const terms = normalizedQuery.split(/\s+/);
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          const searchable =
            `${group.label} ${item.label} ${item.href} ${item.searchKeywords?.join(" ") ?? ""}`.toLowerCase();
          return terms.every((term) => searchable.includes(term));
        }),
      }))
      .filter((group) => group.items.length > 0);
  }, [groups, normalizedQuery]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const shell = document.querySelector<HTMLElement>("[data-app-surface='companion']");
    let frame: number | null = null;
    const updateKeyboard = () => {
      frame = null;
      const editing = document.activeElement?.matches(
        "textarea:not([readonly]):not([disabled]), input:not([readonly]):not([disabled]):not([type='checkbox']):not([type='radio']):not([type='range']):not([type='button']):not([type='submit']):not([type='reset']):not([type='file']):not([type='color']), [contenteditable='true']",
      );
      const keyboardOpen = Boolean(
        editing && viewport && window.innerHeight - viewport.height > 150,
      );
      if (shell) {
        shell.dataset.mobileKeyboard = keyboardOpen ? "open" : "closed";
        if (keyboardOpen && viewport) {
          shell.style.setProperty("--mobile-visual-height", `${viewport.height}px`);
        } else {
          shell.style.removeProperty("--mobile-visual-height");
        }
      }
      const sheet = sheetRef.current;
      if (sheet && viewport) {
        // The iOS keyboard can resize only the visual viewport. Keep the
        // focused search and the scrollable results above its upper edge.
        sheet.style.setProperty("--sheet-available", `${viewport.height}px`);
        sheet.style.bottom = keyboardOpen
          ? `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`
          : "";
      }
    };
    const queueKeyboard = () => {
      if (frame === null) frame = requestAnimationFrame(updateKeyboard);
    };
    queueKeyboard();
    viewport?.addEventListener("resize", queueKeyboard);
    viewport?.addEventListener("scroll", queueKeyboard);
    window.addEventListener("resize", queueKeyboard);
    document.addEventListener("focusin", queueKeyboard);
    document.addEventListener("focusout", queueKeyboard);
    return () => {
      viewport?.removeEventListener("resize", queueKeyboard);
      viewport?.removeEventListener("scroll", queueKeyboard);
      window.removeEventListener("resize", queueKeyboard);
      document.removeEventListener("focusin", queueKeyboard);
      document.removeEventListener("focusout", queueKeyboard);
      if (frame !== null) cancelAnimationFrame(frame);
      if (shell) {
        delete shell.dataset.mobileKeyboard;
        shell.style.removeProperty("--mobile-visual-height");
      }
    };
  }, []);

  return (
    <>
      <header
        aria-label="Mobile app bar"
        data-mobile-nav-hydrated={hydrated ? "true" : "false"}
        data-companion-hero-header={heroRoute ? "true" : undefined}
        data-hero-collapsed={compactTitleVisible ? "true" : "false"}
        data-mobile-root={!backNavigation ? "true" : undefined}
        className="ios-app-header fixed left-0 top-0 z-40 h-[calc(3.25rem+12px+env(safe-area-inset-top,0px))] w-dvw max-w-full px-3 pt-[calc(env(safe-area-inset-top,0px)+12px)]"
      >
        <div
          className={cn(
            "grid h-[3.25rem] items-center gap-2",
            backNavigation
              ? "grid-cols-[2.75rem_minmax(0,1fr)_2.75rem]"
              : "grid-cols-[minmax(0,1fr)_auto]",
          )}
        >
          <Sheet
            open={moreOpen}
            onOpenChange={(open) => {
              setMoreOpen(open);
              if (!open) setQuery("");
            }}
          >
            {backNavigation ? (
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="ios-nav-button focus-aaa relative z-10 size-11"
              >
                <Link
                  href={backNavigation.href}
                  scroll={false}
                  onNavigate={(event) => {
                    if (prepareNavigation(backNavigation.href)) {
                      event.preventDefault();
                    } else if (settingsSection) {
                      // Change the local list/detail state without remounting dirty settings forms.
                      event.preventDefault();
                      window.history.pushState(null, "", backNavigation.href);
                    }
                  }}
                  aria-label={`Back to ${backNavigation.label}`}
                >
                  <ArrowLeft className="size-5" aria-hidden />
                  {!compactTitleVisible && (
                    <span aria-hidden className="ios-parent-title hidden truncate">
                      {backNavigation.label}
                    </span>
                  )}
                </Link>
              </Button>
            ) : (
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="ios-nav-button focus-aaa relative z-10 min-h-11 max-w-full justify-start gap-2 px-1"
                  aria-label={`Open more tools and profile for ${profileLabel}`}
                >
                  <span
                    className="ios-profile-mark grid size-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground"
                    aria-hidden
                  >
                    {profileLabel
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((word) => word.charAt(0))
                      .join("")
                      .toUpperCase()}
                  </span>
                  <span className="ios-profile-name truncate text-sm font-semibold">
                    {compactTitleVisible ? pageTitle : profileLabel}
                  </span>
                  <ChevronDown className="size-4 shrink-0" aria-hidden />
                </Button>
              </SheetTrigger>
            )}
            <SheetContent
              ref={sheetRef}
              side="bottom"
              showCloseButton={false}
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                moreCloseRef.current?.focus({ preventScroll: true });
              }}
              className={cn("ios-navigation-sheet z-[70] gap-0 p-0", previewStyles.navigationSheet)}
            >
              <span className="ios-sheet-handle" aria-hidden />
              <SheetHeader className="ios-sheet-header border-b px-4 pb-3 pt-2 text-left">
                <div className="min-w-0 pr-24">
                  <SheetTitle className="text-[1.375rem] font-bold tracking-tight">
                    Your golf
                  </SheetTitle>
                  <SheetDescription className="mt-0.5 break-words">
                    <span className="block truncate">{profileLabel}</span>
                    <span>
                      Level {level} · {xpFormatter.format(totalXp)} XP
                    </span>
                  </SheetDescription>
                </div>
                <div className="absolute right-16 top-3">
                  <NotificationCentre />
                </div>
                <SheetClose asChild>
                  <Button
                    ref={moreCloseRef}
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="ios-nav-button focus-aaa absolute right-3 top-3 size-11"
                    aria-label="Close navigation"
                  >
                    <X className="size-5" aria-hidden />
                  </Button>
                </SheetClose>
                <label className="relative mt-2 block">
                  <span className="sr-only">Search navigation</span>
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Find a page or tool"
                    className="ios-sheet-search focus-aaa min-h-11 w-full py-2.5 pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground"
                  />
                </label>
              </SheetHeader>
              <ScrollArea key={normalizedQuery ? "search" : "all"} className="min-h-0 flex-1">
                <div className="ios-directory grid gap-4 px-4 py-4">
                  {!normalizedQuery && (
                    <nav
                      className="ios-tool-shortcuts grid grid-cols-4 gap-1"
                      aria-label="Quick links"
                    >
                      {shortcuts.map((tool) => {
                        const Icon = tool.icon;
                        return (
                          <SheetClose key={tool.href} asChild>
                            <Link
                              href={tool.href}
                              className="focus-aaa flex min-h-12 min-w-0 flex-col items-center gap-1 text-center text-xs font-semibold"
                              aria-current={tool.isActive(pathname) ? "page" : undefined}
                            >
                              <span>
                                <Icon className="size-5" aria-hidden />
                              </span>
                              {tool.label}
                            </Link>
                          </SheetClose>
                        );
                      })}
                    </nav>
                  )}
                  {filteredGroups.length > 0 ? (
                    filteredGroups.map((group) => (
                      <MobileNavGroup key={group.label} group={group} pathname={pathname} />
                    ))
                  ) : (
                    <AppEmptyState
                      title="No matching pages"
                      description="Clear the search to see every available destination."
                      primaryAction={
                        <Button type="button" size="sm" onClick={() => setQuery("")}>
                          Clear search
                        </Button>
                      }
                      className="p-4"
                    />
                  )}
                </div>
                <Separator />
                <div className="ios-sheet-footer grid gap-2 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-12 justify-start"
                    onClick={() => {
                      setMoreOpen(false);
                      window.setTimeout(
                        () => window.dispatchEvent(new Event("fkh:open-command-centre")),
                        180,
                      );
                    }}
                  >
                    <Search className="size-4" aria-hidden />
                    Search clubs, rounds and people
                  </Button>
                  <Button asChild variant="outline" className="min-h-12 justify-start">
                    <SheetClose asChild>
                      <AppSurfaceLink href={appSurfaceHref("workbench", location)} preserveLocation>
                        <Monitor className="size-4" aria-hidden />
                        Open full desktop site
                      </AppSurfaceLink>
                    </SheetClose>
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 w-full justify-start"
                      >
                        <LogOut className="size-4" aria-hidden />
                        Sign out
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Sign out of {BRAND_NAME}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Private offline golf data will be cleared from this device before the
                          session ends.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Stay signed in</AlertDialogCancel>
                        <form
                          action="/auth/sign-out"
                          method="post"
                          onSubmit={clearPrivateDataBeforeSignOut}
                        >
                          <AlertDialogAction type="submit" variant="destructive">
                            Sign out
                          </AlertDialogAction>
                        </form>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </ScrollArea>
            </SheetContent>
          </Sheet>

          <div
            className={cn("relative grid min-w-0 place-items-center", !backNavigation && "hidden")}
          >
            <p
              suppressHydrationWarning
              className={cn(
                "ios-inline-title w-full max-w-full min-w-0 truncate text-center transition-opacity duration-150 motion-reduce:transition-none",
                compactTitleVisible ? "opacity-100" : "pointer-events-none opacity-0",
              )}
              data-mobile-route-label
              data-compact-title-visible={compactTitleVisible ? "true" : "false"}
              aria-hidden={!compactTitleVisible}
            >
              {pageTitle}
            </p>
          </div>

          {backNavigation ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="ios-nav-button focus-aaa size-11 justify-self-end"
              aria-label="Open more navigation"
              aria-haspopup="dialog"
              onClick={() => setMoreOpen(true)}
            >
              <MoreHorizontal className="size-5" aria-hidden />
            </Button>
          ) : (
            <Button
              asChild
              variant="ghost"
              className="ios-nav-button ios-import-button focus-aaa min-h-11 justify-self-end px-4 text-sm font-semibold"
            >
              <Link href="/import" prefetch={false} aria-label="Import launch-monitor data">
                <Plus className="size-4" strokeWidth={2.5} aria-hidden />
                <span aria-hidden>Import</span>
              </Link>
            </Button>
          )}
        </div>
      </header>

      <nav aria-label="Mobile primary" className="fixed bottom-0 left-0 z-40 w-dvw max-w-full">
        <div className="ios-tab-bar grid grid-cols-4 px-1 pb-[calc(0.35rem+env(safe-area-inset-bottom))] pt-1">
          {mobilePrimaryItems.map((item) => {
            const Icon = item.icon;
            const active = item.isActive(pathname);

            return (
              <Link
                key={`${item.label}-${item.href}`}
                href={item.href}
                scroll={false}
                onNavigate={(event) => {
                  if (prepareNavigation(item.href)) event.preventDefault();
                }}
                prefetch={prefetch && (!active || item.href !== location)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "ios-tab-item focus-aaa flex min-h-14 touch-manipulation flex-col items-center justify-center gap-0.5 px-1 outline-none transition-[color,transform] duration-100 ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100",
                  active ? "font-semibold" : "",
                )}
              >
                <span className="ios-tab-icon grid place-items-center">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

async function clearPrivateDataBeforeSignOut(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const form = event.currentTarget;
  await purgePrivateClientData();
  form.submit();
}

function MobileNavGroup({ group, pathname }: { group: AppNavGroup; pathname: string }) {
  return (
    <section className="ios-drawer-group overflow-hidden rounded-xl border border-border/80 bg-card">
      <h3 className="ios-directory-heading px-3 py-2 text-sm font-semibold">{group.label}</h3>
      <div className="grid sm:grid-cols-2">
        {group.items.map((item) => {
          const Icon = item.icon;
          const active = item.isActive(pathname);

          return (
            <SheetClose key={`${group.label}-${item.label}-${item.href}`} asChild>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="focus-aaa outline-none"
              >
                <Item
                  variant={active ? "muted" : "default"}
                  size="sm"
                  className="min-h-12 rounded-none border-x-0 border-t-0 last:border-b-0"
                >
                  <ItemMedia>
                    <Icon className="size-4" aria-hidden />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>{item.label}</ItemTitle>
                  </ItemContent>
                  {item.badge ? (
                    <ItemActions>
                      <Badge variant="secondary" className="text-[10px]">
                        {item.badge}
                      </Badge>
                    </ItemActions>
                  ) : null}
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                </Item>
              </Link>
            </SheetClose>
          );
        })}
      </div>
    </section>
  );
}
