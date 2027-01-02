"use client";

import { ChevronDown } from "lucide-react";
import { useRef, useSyncExternalStore } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import styles from "./dashboard.module.css";

const sections = [
  ["bag-view", "3D bag"],
  ["club-progress", "Club trends"],
  ["practice", "Practice"],
  ["driver-speed", "Driver & speed"],
  ["delivery", "Club delivery"],
  ["readiness", "Round readiness"],
  ["current-work", "Current work"],
] as const;

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function DashboardSections() {
  const selection = useRef<HTMLElement | null>(null);
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => "",
  );
  const more = sections.slice(3);
  function link([id, label]: (typeof sections)[number]) {
    return (
      <a key={id} href={`#${id}`} aria-current={hash === `#${id}` ? "location" : undefined}>
        {label}
      </a>
    );
  }
  return (
    <nav aria-label="Dashboard sections" className={styles.sections}>
      {sections.map(link)}
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="More dashboard sections"
          data-active={more.some(([id]) => hash === `#${id}`)}
        >
          More <ChevronDown size={16} aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-52"
          onCloseAutoFocus={(event) => {
            // Keep the native anchor scroll on selection. Escape still returns to More.
            const destination = selection.current;
            selection.current = null;
            if (!destination?.isConnected) return;
            event.preventDefault();
            destination.focus({ preventScroll: true });
          }}
        >
          {more.map((section) => (
            <DropdownMenuItem
              key={section[0]}
              asChild
              onSelect={() => {
                selection.current = document.getElementById(section[0]);
              }}
              className="min-h-11 px-3 aria-[current=location]:font-semibold"
            >
              {link(section)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}
