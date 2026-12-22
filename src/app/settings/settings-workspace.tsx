"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  LayoutGrid,
  ChevronRight,
  CircleUser,
  CreditCard,
  Database,
  Gauge,
  LockKeyhole,
  Moon,
  Search,
  Trash2,
  UsersRound,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useClientReady } from "@/hooks/use-client-ready";
import styles from "./settings-workspace.module.css";
const sectionIcons: Record<string, typeof Bell> = {
  general: CircleUser,
  appearance: Moon,
  privacy: LockKeyhole,
  sharing: UsersRound,
  notifications: Bell,
  data: Database,
  offline: WifiOff,
  billing: CreditCard,
  danger: Trash2,
};
export function SettingsWorkspace({
  initialSection,
  items,
}: {
  initialSection: string | null;
  items: Array<{ id: string; label: string; description: string; content: ReactNode }>;
}) {
  const ready = useClientReady();
  const sectionParam = useSearchParams().get("section");
  const returnTo = useRef<HTMLButtonElement | null>(null);
  const [active, setActive] = useState<string | null>(initialSection);
  const [q, setQ] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const focusSelection = useRef(false);
  const query = q.trim().toLowerCase();
  const matchingItems = items.filter((item) =>
    `${item.label} ${item.description}`.toLowerCase().includes(query),
  );
  useEffect(() => {
    if (!focusSelection.current) return;
    focusSelection.current = false;
    if (active) document.getElementById(`settings-heading-${active}`)?.focus();
    else (returnTo.current ?? searchRef.current)?.focus();
  }, [active]);
  useEffect(() => {
    const sync = (event?: PopStateEvent) => {
      if (event) focusSelection.current = true;
      const key = event ? new URL(location.href).searchParams.get("section") : sectionParam;
      setActive(
        items.some((i) => i.id === key)
          ? key
          : matchMedia("(min-width:1024px)").matches
            ? "general"
            : null,
      );
    };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [items, sectionParam]);
  const select = (key: string | null) => {
    if (key === active) {
      if (key) document.getElementById(`settings-heading-${key}`)?.focus();
      else searchRef.current?.focus();
    } else {
      focusSelection.current = true;
      setActive(key);
    }
    const url = new URL(location.href);
    if (key) url.searchParams.set("section", key);
    else url.searchParams.delete("section");
    for (const flag of ["saved", "invite", "inviteAccepted", "inviteCancelled", "memberRemoved"])
      url.searchParams.delete(flag);
    history.pushState(null, "", url.pathname + url.search);
  };
  return (
    <div className={styles.workspace} data-has-selection={!!active}>
      <nav className={styles.navigation} aria-label="Settings sections">
        <label className={styles.search}>
          <span className="max-lg:sr-only">Find a settings section</span>
          <Search size={18} aria-hidden className="lg:hidden" />
          <input
            ref={searchRef}
            placeholder="Find a settings section"
            type="search"
            aria-describedby="settings-search-results"
            className="min-h-11 rounded-lg border bg-background px-3"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <div className={styles.rows}>
          {matchingItems.map((i) => {
            const Icon = sectionIcons[i.id] ?? CircleUser;
            return (
              <Button
                key={i.id}
                data-kind={i.id}
                disabled={!ready}
                variant={active === i.id ? "secondary" : "outline"}
                className="min-h-11 h-auto justify-start whitespace-normal text-left"
                aria-current={active === i.id ? "page" : undefined}
                onClick={(event) => {
                  returnTo.current = event.currentTarget;
                  select(i.id);
                }}
              >
                <span aria-hidden className={styles.symbol}>
                  <Icon size={17} />
                </span>
                {i.label}
                <ChevronRight
                  aria-hidden
                  className="ml-auto size-4 text-muted-foreground lg:hidden"
                />
              </Button>
            );
          })}
        </div>
        <p
          id="settings-search-results"
          role={query || matchingItems.length === 0 ? "status" : undefined}
          className="mt-3 text-sm text-muted-foreground empty:hidden"
        >
          {matchingItems.length === 0
            ? "No settings sections match. Try account, privacy, notifications or billing."
            : query
              ? `${matchingItems.length} settings sections match.`
              : ""}
        </p>
        {q ? (
          <Button
            type="button"
            variant="ghost"
            className="mt-2 min-h-11 justify-self-start"
            onClick={() => {
              setQ("");
              searchRef.current?.focus();
            }}
          >
            Clear search
          </Button>
        ) : null}
        {!q ? (
          <Link className={styles.calibration} href="/equipment/launch-monitors/calibration">
            <Gauge aria-hidden size={19} />
            Launch monitor calibration
            <ChevronRight aria-hidden className="ml-auto size-4" />
          </Link>
        ) : null}
      </nav>
      <div className="min-w-0">
        {active ? (
          <Button
            variant="outline"
            className={styles.back}
            onClick={() => select(null)}
            aria-label="All settings sections"
          >
            <LayoutGrid className="size-4" aria-hidden />
            <span className="hidden lg:inline">All settings sections</span>
            <span className="lg:hidden">Sections</span>
          </Button>
        ) : (
          <p className="hidden text-sm text-muted-foreground lg:block">
            Choose a section. Unsaved changes stay on this page when you move between sections.
          </p>
        )}
        {items.map((i) => (
          <section
            key={i.id}
            style={{ display: active === i.id ? "block" : "none" }}
            aria-label={i.label}
          >
            <header className="mb-5 border-b pb-4">
              <h2
                id={`settings-heading-${i.id}`}
                tabIndex={-1}
                className="min-h-11 content-center scroll-mt-20 text-2xl font-bold leading-tight tracking-tight outline-none focus-visible:underline lg:text-xl lg:font-semibold"
              >
                {i.label}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">{i.description}</p>
            </header>
            {i.content}
          </section>
        ))}
      </div>
    </div>
  );
}
