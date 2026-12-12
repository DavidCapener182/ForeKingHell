"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import styles from "./navigation-section.module.css";

/** Section-subheading navigation composition. Icon mode exposes every item. */
export function NavigationSection({
  label,
  icon: Icon,
  activeLabel,
  iconMode,
  children,
}: {
  label: string;
  icon?: LucideIcon;
  activeLabel?: string;
  iconMode: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [manualOpen, setManualOpen] = useState<boolean | null>(null);
  const expanded = iconMode || (manualOpen ?? (Boolean(activeLabel) || label === "Home"));
  return (
    <>
      <button
        type="button"
        className={styles.heading}
        hidden={iconMode}
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setManualOpen(!expanded)}
      >
        {Icon && <Icon size={17} aria-hidden />}
        <span>
          {label}
          {!expanded && activeLabel ? <span className={styles.active}>{activeLabel}</span> : null}
        </span>
        <ChevronDown aria-hidden className={styles.chevron} data-expanded={expanded} />
      </button>
      <div className={styles.links} id={id} hidden={!expanded}>
        {children}
      </div>
    </>
  );
}
