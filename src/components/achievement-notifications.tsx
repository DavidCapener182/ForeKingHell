"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Trophy, ChevronDown, ExternalLink, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ACHIEVEMENT_UNLOCK_FLASH_COOKIE } from "@/lib/achievements/notification-cookie";
import { achievementUnlockHref } from "@/lib/alert-links";
import type { AchievementUnlockNotification } from "@/lib/achievements/types";
import { cn } from "@/lib/utils";

const ACHIEVEMENT_UNLOCK_EVENT = "fkh:achievement-unlocks";
const AUTO_DISMISS_MS = 12000;
const MAX_VISIBLE_TOASTS = 3;
const MAX_ITEMS_PER_TOAST = 4;

type AchievementUnlockEvent = CustomEvent<AchievementUnlockNotification[]>;

type AchievementToast = {
  id: string;
  notifications: AchievementUnlockNotification[];
  totalCount: number;
};

type Props = {
  children: React.ReactNode;
  initialNotifications: AchievementUnlockNotification[];
};

export function notifyAchievementUnlocks(notifications: AchievementUnlockNotification[]) {
  if (typeof window === "undefined" || notifications.length === 0) {
    return;
  }

  window.dispatchEvent(new CustomEvent(ACHIEVEMENT_UNLOCK_EVENT, { detail: notifications }));
}

export function AchievementNotificationProvider({ children, initialNotifications }: Props) {
  const [toasts, setToasts] = useState<AchievementToast[]>([]);
  const seenNotificationKeys = useRef(new Set<string>());
  const initialSignature = useMemo(
    () => notificationSignature(initialNotifications),
    [initialNotifications],
  );

  const pushNotifications = useCallback((notifications: AchievementUnlockNotification[]) => {
    const freshNotifications = notifications.filter((notification) => {
      const key = notificationKey(notification);

      if (seenNotificationKeys.current.has(key)) {
        return false;
      }

      seenNotificationKeys.current.add(key);
      return true;
    });

    if (freshNotifications.length === 0) {
      return;
    }

    const toast: AchievementToast = {
      id: `${Date.now()}-${freshNotifications.map((notification) => notification.achievementId).join("-")}`,
      notifications: freshNotifications.slice(0, MAX_ITEMS_PER_TOAST),
      totalCount: freshNotifications.length,
    };

    setToasts((current) => [toast, ...current].slice(0, MAX_VISIBLE_TOASTS));
  }, []);

  useEffect(() => {
    if (initialNotifications.length === 0) {
      return;
    }

    pushNotifications(initialNotifications);
    clearFlashCookie();
  }, [initialNotifications, initialSignature, pushNotifications]);

  useEffect(() => {
    function handleAchievementUnlock(event: Event) {
      const notifications = (event as AchievementUnlockEvent).detail;

      if (Array.isArray(notifications)) {
        pushNotifications(notifications);
      }
    }

    window.addEventListener(ACHIEVEMENT_UNLOCK_EVENT, handleAchievementUnlock);
    return () => window.removeEventListener(ACHIEVEMENT_UNLOCK_EVENT, handleAchievementUnlock);
  }, [pushNotifications]);

  return (
    <>
      <div
        data-achievement-toast-viewport
        aria-live="polite"
        aria-atomic="true"
        className="mx-4 my-3 flex min-w-0 flex-col gap-3 empty:hidden"
      >
        {toasts.map((toast) => (
          <AchievementToastCard
            key={toast.id}
            toast={toast}
            onDismiss={() => {
              setToasts((current) => current.filter((item) => item.id !== toast.id));
            }}
          />
        ))}
      </div>
      {children}
    </>
  );
}

function AchievementToastCard({
  toast,
  onDismiss,
}: {
  toast: AchievementToast;
  onDismiss: () => void;
}) {
  const hiddenCount = toast.totalCount - toast.notifications.length;
  const [open, setOpen] = useState(true);
  const [paused, setPaused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const title =
    toast.totalCount === 1 ? "Achievement unlocked" : `${toast.totalCount} achievements unlocked`;
  const onDismissRef = useRef(onDismiss);
  const dismissTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  const beginDismiss = useCallback(() => {
    setOpen(false);

    if (dismissTimerRef.current !== null) {
      return;
    }

    dismissTimerRef.current = window.setTimeout(
      () => {
        onDismissRef.current();
      },
      readMotionDuration("--toast-close", 180),
    );
  }, []);

  useEffect(() => {
    if (paused || expanded) return;
    const autoDismissTimer = window.setTimeout(beginDismiss, AUTO_DISMISS_MS);

    return () => window.clearTimeout(autoDismissTimer);
  }, [beginDismiss, expanded, paused]);

  useEffect(
    () => () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    },
    [],
  );

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
      data-open={open ? "true" : "false"}
      className={cn(
        "t-toast @container pointer-events-auto overflow-hidden rounded-[8px] border border-border bg-card text-foreground shadow-sm",
        open && "is-open",
      )}
    >
      <div
        data-award-head
        className="flex items-center gap-2 px-3 py-1.5 @max-[230px]:flex-wrap @max-[230px]:px-1"
      >
        <button
          type="button"
          data-award-summary
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded((value) => !value)}
          className="group flex @max-[230px]:basis-full @max-[230px]:flex-wrap min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left text-sm focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-lg @max-[230px]:hidden bg-[var(--status-warning-surface)] text-[var(--status-warning-foreground)]">
            <Trophy className="size-5" aria-hidden />
          </span>
          <strong className="min-w-0 [overflow-wrap:anywhere]">{title}</strong>
          <ChevronDown
            className="ml-auto size-4 shrink-0 group-aria-expanded:rotate-180 motion-safe:transition-transform"
            aria-hidden
          />
        </button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="ml-auto size-11 shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={beginDismiss}
          aria-label="Dismiss achievement notification"
        >
          <X className="size-4" />
        </Button>
      </div>
      <div
        id={detailsId}
        data-award-details
        data-expanded={expanded}
        hidden={!expanded}
        className="space-y-2 border-t px-4 py-3"
      >
        {toast.notifications.map((notification) => (
          <Link
            key={notificationKey(notification)}
            href={achievementUnlockHref(notification.achievementId)}
            className="block rounded-[8px] border border-border bg-muted/40 px-3 py-2 transition-colors hover:bg-muted"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 max-w-full break-words text-sm font-medium">
                {notification.name}
              </p>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Badge className={cn("border capitalize", tierToastStyles[notification.tier])}>
                  {notification.tier}
                </Badge>
                <ExternalLink className="size-3.5 text-muted-foreground" />
              </div>
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="min-w-0 break-words">{notification.description}</span>
              <span className="min-w-0 break-all font-medium text-primary">
                +{notification.xpAwarded.toLocaleString("en-GB")} XP
              </span>
            </div>
          </Link>
        ))}
        {hiddenCount > 0 ? (
          <p className="px-1 text-xs text-muted-foreground">
            +{hiddenCount.toLocaleString("en-GB")} more unlocks
          </p>
        ) : null}
        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-auto min-h-11 w-full flex-wrap whitespace-normal break-words border-border bg-muted/40 text-foreground hover:bg-muted hover:text-foreground"
        >
          <Link href="/achievements">
            <span className="min-w-0 break-words">View achievements</span>
            <ExternalLink className="size-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

const tierToastStyles = {
  bronze: "border-border bg-muted text-foreground",
  silver: "border-border bg-muted text-foreground",
  gold: "border-border bg-muted text-foreground",
  platinum: "border-border bg-muted text-foreground",
  diamond: "border-border bg-muted text-foreground",
  hidden: "border-border bg-muted text-foreground",
} as const;

function notificationKey(notification: AchievementUnlockNotification) {
  return `${notification.achievementId}:${notification.unlockedAt}`;
}

function notificationSignature(notifications: AchievementUnlockNotification[]) {
  return notifications.map(notificationKey).join("|");
}

function clearFlashCookie() {
  document.cookie = `${ACHIEVEMENT_UNLOCK_FLASH_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`;
}

function readMotionDuration(property: string, fallbackMs: number) {
  const value = window.getComputedStyle(document.documentElement).getPropertyValue(property).trim();
  const parsed = Number.parseFloat(value);

  if (!Number.isFinite(parsed)) {
    return fallbackMs;
  }

  return value.endsWith("ms") ? parsed : value.endsWith("s") ? parsed * 1000 : fallbackMs;
}
