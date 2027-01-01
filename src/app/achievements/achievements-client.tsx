"use client";
import { useClientReady } from "@/hooks/use-client-ready";
import { TrophyCup } from "./trophy-cup";
import cabinet from "./trophy-cabinet.module.css";
import { PersonalBestReveal } from "@/components/app/personal-best-reveal";
import { formatUnlockDate, shortMonthNames, unlockDayKey } from "./unlock-date";

import { useEffect, useMemo, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Lock,
  RotateCcw,
  Trophy,
  Zap,
} from "lucide-react";

import { syncAchievementsAction } from "@/app/achievements/actions";
import { notifyAchievementUnlocks } from "@/components/achievement-notifications";
import { EmptyState } from "@/components/app/empty-state";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { AchievementFilterControls } from "@/app/achievements/achievement-filter-controls";
import boardStyles from "@/app/course-records/course-record-board.module.css";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { achievementDomId } from "@/lib/alert-links";
import type { AchievementPageData, AchievementView } from "@/lib/achievements/service";
import type { AchievementTier } from "@/lib/achievements/types";
import { cn } from "@/lib/utils";

type Props = {
  data: AchievementPageData;
  focusAchievementId: string | null;
  presentation: "companion" | "workbench";
  compactCatalogue?: boolean;
};

const AchievementUnlockLedger = dynamic(
  () =>
    import("@/app/achievements/achievement-unlock-ledger").then(
      (module) => module.AchievementUnlockLedger,
    ),
  { ssr: false },
);

const categoryLabels: Record<string, string> = {
  data: "Data",
  power: "Power",
  accuracy: "Accuracy",
  launch: "Launch",
  strike: "Strike",
  driver: "Driver",
  fiveWood: "5W",
  gapping: "Gapping",
  consistency: "Consistency",
  coach: "Coach",
  progress: "Progress",
  speed: "Speed",
  mileage: "Mileage",
  scoring: "Scoring",
  putting: "Putting",
  shortGame: "Short Game",
  roundStats: "Round Stats",
  realRounds: "Real Rounds",
  hidden: "Hidden",
};

const clubOrder = [
  "driver",
  "3w",
  "5w",
  "7w",
  "3h",
  "4h",
  "5h",
  "4i",
  "5i",
  "6i",
  "7i",
  "8i",
  "9i",
  "pw",
  "gw",
  "sw",
  "lw",
];

const clubLabels: Record<string, string> = {
  driver: "Driver",
  "3w": "3W",
  "5w": "5W",
  "7w": "7W",
  "3h": "3H",
  "4h": "4H",
  "5h": "5H",
  "4i": "4i",
  "5i": "5i",
  "6i": "6i",
  "7i": "7i",
  "8i": "8i",
  "9i": "9i",
  pw: "PW",
  gw: "GW",
  sw: "SW",
  lw: "LW",
};

const tierStyles: Record<AchievementTier, string> = {
  bronze:
    "border-[var(--status-warning-border)] bg-[var(--status-warning-surface)] text-[var(--status-warning-foreground)]",
  silver: "border-border bg-muted text-muted-foreground",
  gold: "border-primary/30 bg-primary/10 text-primary",
  platinum:
    "border-[var(--status-information-border)] bg-[var(--status-information-surface)] text-[var(--status-information-foreground)]",
  diamond: "border-primary bg-primary text-primary-foreground",
  hidden: "border-dashed border-border bg-background text-muted-foreground",
};

const tierLabels: Record<AchievementTier, string> = {
  bronze: "Bronze",
  silver: "Silver",
  gold: "Gold",
  platinum: "Platinum",
  diamond: "Master",
  hidden: "Hidden",
};

const trophyTiers: AchievementTier[] = ["bronze", "silver", "gold", "platinum", "diamond"];
const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const weekdayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const shortWeekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const calendarGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
  gap: "0.25rem",
} as const;

const calendarCellStyle = {
  aspectRatio: "1 / 1",
  minHeight: "2.75rem",
  width: "100%",
} as const;
const defaultCatalogueLimit = 72;

const defaultStatusFilter = "all";
const defaultHideCompleted = true;
type MobileAchievementTab = "next" | "cabinet" | "catalogue" | "calendar";

const mobileAchievementTabs: Array<{ id: MobileAchievementTab; label: string }> = [
  { id: "next", label: "Next" },
  { id: "cabinet", label: "Cabinet" },
  { id: "catalogue", label: "Catalogue" },
  { id: "calendar", label: "Calendar" },
];

export function AchievementsClient({
  data,
  focusAchievementId,
  presentation,
  compactCatalogue = false,
}: Props) {
  const isCompanion = presentation === "companion";
  const cataloguePageSize = compactCatalogue || isCompanion ? 12 : defaultCatalogueLimit;
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const initialCalendarDay = latestUnlockedDayFromAchievements(data.achievements);
  const [statusFilter, setStatusFilter] = useState(defaultStatusFilter);
  const [typeFilter, setTypeFilter] = useState("all");
  const [clubFilter, setClubFilter] = useState("all");
  const [tierFilter, setTierFilter] = useState("all");
  const [hideCompleted, setHideCompleted] = useState(defaultHideCompleted);
  const [query, setQuery] = useState("");
  const [mobileTab, setMobileTab] = useState<MobileAchievementTab>(() =>
    focusAchievementId ? "catalogue" : "next",
  );
  const [catalogueLimit, setCatalogueLimit] = useState(cataloguePageSize);
  const [dismissedFocusId, setDismissedFocusId] = useState<string | null>(null);
  const focusedAchievementId =
    focusAchievementId && dismissedFocusId !== focusAchievementId ? focusAchievementId : "";
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<string | null>(initialCalendarDay);
  const [calendarMonth, setCalendarMonth] = useState(() =>
    monthKeyFromDayKey(initialCalendarDay ?? unlockDayKey(new Date())),
  );

  useEffect(() => {
    if (!data.needsSync) {
      return;
    }

    startTransition(async () => {
      const result = await syncAchievementsAction();

      if (result.unlockedAchievements.length > 0) {
        notifyAchievementUnlocks(result.unlockedAchievements);
      }

      router.refresh();
    });
  }, [data.needsSync, router]);

  const unlockCalendar = useMemo(() => buildUnlockCalendar(data.achievements), [data.achievements]);
  const effectiveCalendarDay = selectedCalendarDay ?? unlockCalendar.latestDay;

  const typeOptions = useMemo(
    () =>
      data.categorySummaries.map((summary) => ({
        id: summary.category,
        label: categoryLabels[summary.category] ?? summary.category,
        total: summary.total,
        unlocked: summary.unlocked,
      })),
    [data.categorySummaries],
  );

  const trackedClubTypeSet = useMemo(() => new Set(data.trackedClubTypes), [data.trackedClubTypes]);

  const clubOptions = useMemo(() => {
    const clubCounts = new Map<string, { total: number; unlocked: number }>();

    for (const achievement of data.achievements) {
      for (const clubType of achievement.clubTypes ?? []) {
        if (!trackedClubTypeSet.has(clubType)) {
          continue;
        }

        const current = clubCounts.get(clubType) ?? { total: 0, unlocked: 0 };
        current.total += 1;
        current.unlocked += achievement.unlocked ? 1 : 0;
        clubCounts.set(clubType, current);
      }
    }

    return [...clubCounts.entries()]
      .sort(([left], [right]) => clubSortValue(left) - clubSortValue(right))
      .map(([clubType, counts]) => ({
        id: clubType,
        label: clubLabels[clubType] ?? clubType.toUpperCase(),
        ...counts,
      }));
  }, [data.achievements, trackedClubTypeSet]);

  const tierOptions = useMemo(
    () =>
      trophyTiers.map((tier) => {
        const achievements = data.achievements.filter((achievement) => achievement.tier === tier);

        return {
          id: tier,
          label: tierLabels[tier],
          total: achievements.length,
          unlocked: achievements.filter((achievement) => achievement.unlocked).length,
        };
      }),
    [data.achievements],
  );

  const trophyCabinet = tierOptions.map((tier) => ({
    ...tier,
    completion: Math.round((tier.unlocked / Math.max(1, tier.total)) * 100),
  }));
  const unlockLedger = useMemo(
    () =>
      data.achievements
        .filter((achievement) => achievement.unlocked)
        .sort((left, right) => {
          const leftTime = left.unlockedAt ? new Date(left.unlockedAt).getTime() : 0;
          const rightTime = right.unlockedAt ? new Date(right.unlockedAt).getTime() : 0;
          return rightTime - leftTime;
        }),
    [data.achievements],
  );
  const focusedAchievement = focusedAchievementId
    ? data.achievements.find((achievement) => achievement.id === focusedAchievementId)
    : null;

  const filteredAchievements = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return data.achievements.filter((achievement) => {
      if (focusedAchievementId) {
        return achievement.id === focusedAchievementId;
      }

      if (hideCompleted && achievement.unlocked) {
        return false;
      }

      if (!hideCompleted && statusFilter === "unlocked" && !achievement.unlocked) {
        return false;
      }

      if (typeFilter !== "all" && achievement.category !== typeFilter) {
        return false;
      }

      if (clubFilter !== "all" && !(achievement.clubTypes ?? []).includes(clubFilter)) {
        return false;
      }

      if (tierFilter !== "all" && achievement.tier !== tierFilter) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      const clubText = (achievement.clubTypes ?? [])
        .map((clubType) => clubLabels[clubType] ?? clubType)
        .join(" ");

      return `${achievement.name} ${achievement.description} ${achievement.category} ${achievement.triggerType} ${clubText}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [
    clubFilter,
    data.achievements,
    focusedAchievementId,
    hideCompleted,
    query,
    statusFilter,
    tierFilter,
    typeFilter,
  ]);
  const isFiltered =
    statusFilter !== defaultStatusFilter ||
    typeFilter !== "all" ||
    clubFilter !== "all" ||
    tierFilter !== "all" ||
    hideCompleted !== defaultHideCompleted ||
    Boolean(query.trim()) ||
    Boolean(focusedAchievementId);
  const shownAchievements = focusedAchievementId
    ? filteredAchievements.slice(0, 1)
    : filteredAchievements.slice(0, catalogueLimit);
  const remainingFilteredAchievementCount = Math.max(
    0,
    filteredAchievements.length - shownAchievements.length,
  );
  const nextUnlock =
    data.achievements
      .filter((achievement) => !achievement.unlocked)
      .sort((left, right) => (right.progressPercent ?? -1) - (left.progressPercent ?? -1))[0] ??
    null;

  function clearFilters() {
    setDismissedFocusId(focusAchievementId);
    setStatusFilter(defaultStatusFilter);
    setTypeFilter("all");
    setClubFilter("all");
    setTierFilter("all");
    setHideCompleted(defaultHideCompleted);
    setQuery("");
    setCatalogueLimit(cataloguePageSize);
  }

  function updateQuery(value: string) {
    setQuery(value);
    setCatalogueLimit(cataloguePageSize);
  }

  function updateTypeFilter(value: string) {
    setTypeFilter(value);
    setCatalogueLimit(cataloguePageSize);
  }

  function updateClubFilter(value: string) {
    setClubFilter(value);
    setCatalogueLimit(cataloguePageSize);
  }

  function updateTierFilter(value: string) {
    setTierFilter(value);
    setCatalogueLimit(cataloguePageSize);
  }

  function showUnlockedAchievements() {
    setHideCompleted(false);
    setStatusFilter("unlocked");
    setCatalogueLimit(cataloguePageSize);
  }

  function showAllAchievements() {
    setHideCompleted(false);
    setStatusFilter("all");
    setCatalogueLimit(cataloguePageSize);
  }

  return (
    <div className="space-y-5">
      {isCompanion ? <MobileAchievementTabs tab={mobileTab} onTabChange={setMobileTab} /> : null}

      <div className={cabinet.overview} data-full={!isCompanion || undefined}>
        {!isCompanion || mobileTab === "cabinet" ? (
          <Card className="premium-card min-w-0" data-trophy-cabinet>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <CardTitle>Trophy cabinet</CardTitle>
                {tierFilter !== "all" ? (
                  <Button
                    variant="ghost"
                    className="min-h-11"
                    onClick={() => updateTierFilter("all")}
                  >
                    All tiers
                  </Button>
                ) : null}
              </div>
              <CardDescription>
                Choose a tier to see your trophies and the next targets.
              </CardDescription>
            </CardHeader>
            <CardContent className="min-w-0 space-y-3">
              <TrophyTierFilter
                tiers={trophyCabinet}
                value={tierFilter}
                onValueChange={(tier) => {
                  setDismissedFocusId(focusAchievementId);
                  updateTierFilter(tier);
                }}
              />
              <TrophySpotlight
                key={tierFilter}
                achievements={unlockLedger}
                tier={tierFilter}
                onCatalogue={() => {
                  clearFilters();
                  showAllAchievements();
                  updateTierFilter(tierFilter);
                  setMobileTab("catalogue");
                }}
              />
            </CardContent>
          </Card>
        ) : null}
        {!isCompanion || mobileTab === "next" ? (
          <section className="min-w-0">
            <NextUnlockCard
              achievement={nextUnlock}
              totalXp={data.totalXp}
              unlockedCount={data.unlockedCount}
              totalCount={data.totalCount}
            />
          </section>
        ) : null}
      </div>

      {!isCompanion || mobileTab === "next" ? (
        <section className="grid items-start gap-4 lg:grid-cols-[0.85fr_1.15fr]">
          <Card
            data-mobile-preserve-dark
            className="border border-zinc-800 bg-[#111827] text-white shadow-[0_18px_44px_rgba(7,17,11,0.18)]"
            style={{
              background:
                "linear-gradient(135deg, rgba(52, 211, 153, 0.14), transparent 42%), #111827",
              boxShadow: "0 18px 44px rgba(7, 17, 11, 0.18)",
            }}
          >
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <CardDescription className="text-zinc-300">Player level</CardDescription>
                  <CardTitle className="mt-1 text-3xl font-semibold tracking-normal sm:mt-2 sm:text-5xl">
                    Level {data.level.level}
                  </CardTitle>
                </div>
                <div className="grid size-10 place-items-center rounded-lg bg-white/10 sm:size-12">
                  <Zap className="size-5 text-emerald-300 sm:size-6" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 sm:space-y-4">
              <div
                className="grid gap-3"
                style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,12rem),1fr))" }}
              >
                <Metric label="Total XP" value={data.totalXp.toLocaleString("en-GB")} dark />
                <Metric
                  label="Unlocked"
                  value={`${data.unlockedCount.toLocaleString("en-GB")} / ${data.totalCount.toLocaleString("en-GB")}`}
                  dark
                />
                <Metric
                  label="Next level"
                  value={`${data.level.progressXp}/${data.level.neededXp}`}
                  dark
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm text-zinc-300">
                  <span>XP to level {data.level.level + 1}</span>
                  <span>{data.level.progressPercent}%</span>
                </div>
                <Progress
                  value={data.level.progressPercent}
                  className="bg-white/15 [&_[data-slot=progress-indicator]]:bg-emerald-300"
                />
              </div>
              {data.needsSync || isPending ? (
                <p className="text-sm text-zinc-300">
                  {isPending
                    ? "Syncing historical rounds and provider sessions…"
                    : "Achievement sync queued."}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card className="premium-card">
            <CardHeader>
              <CardTitle>Latest achievements gained</CardTitle>
              <CardDescription>
                Last 10 unlocks with source evidence where available.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isCompanion ? (
                <>
                  <div
                    role="group"
                    aria-label="Latest achievements gained list"
                    className="space-y-3"
                  >
                    {data.recentUnlocks.slice(0, 3).map((achievement) => (
                      <RecentUnlock
                        key={achievement.id}
                        achievement={achievement}
                        presentation="companion"
                      />
                    ))}
                  </div>
                  {data.recentUnlocks.length > 3 ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-3 w-full"
                      onClick={() => setMobileTab("calendar")}
                    >
                      Open achievement history
                    </Button>
                  ) : null}
                </>
              ) : (
                <div
                  role="region"
                  aria-label="Latest achievements gained desktop list"
                  className="max-h-[22rem] space-y-3 overflow-y-auto pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  tabIndex={0}
                >
                  {data.recentUnlocks.map((achievement) => (
                    <RecentUnlock
                      key={achievement.id}
                      achievement={achievement}
                      presentation="workbench"
                    />
                  ))}
                </div>
              )}
              {data.recentUnlocks.length === 0 ? (
                <div className="apple-panel p-4 text-sm text-muted-foreground">
                  Import provider sessions or complete round scorecards to start unlocking.
                </div>
              ) : null}
            </CardContent>
          </Card>
        </section>
      ) : null}

      {!isCompanion ? <AchievementUnlockLedger achievements={unlockLedger} /> : null}

      {!isCompanion ? (
        <section className="grid gap-3 md:grid-cols-4">
          <Metric label="Catalog" value={data.totalCount.toLocaleString("en-GB")} />
          <Metric label="Provider + round" value="Enabled" />
          <Metric
            label="Hidden found"
            value={data.achievements
              .filter((achievement) => achievement.hidden && achievement.unlocked)
              .length.toString()}
          />
          <Metric
            label="Completion"
            value={`${Math.round((data.unlockedCount / Math.max(1, data.totalCount)) * 100)}%`}
          />
        </section>
      ) : null}

      {!isCompanion || mobileTab === "calendar" ? (
        <div id="award-calendar" className="scroll-mt-24">
          <AchievementUnlockCalendar
            calendar={unlockCalendar}
            monthKey={calendarMonth}
            selectedDay={effectiveCalendarDay}
            onMonthChange={setCalendarMonth}
            onSelectedDayChange={setSelectedCalendarDay}
          />
        </div>
      ) : null}

      {!isCompanion || mobileTab === "catalogue" ? (
        <Card id="award-catalogue" className="premium-card scroll-mt-24">
          <CardHeader className="gap-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle>Achievement catalogue</CardTitle>
                <CardDescription>
                  Major badges plus generated club metric ladders from launch monitor and round
                  data.
                </CardDescription>
              </div>
            </div>
            <AchievementFilterControls
              query={query}
              onQuery={updateQuery}
              values={{ type: typeFilter, club: clubFilter, tier: tierFilter, hide: hideCompleted }}
              options={{ type: typeOptions, club: clubOptions, tier: tierOptions }}
              onReset={() => {
                clearFilters();
                setHideCompleted(false);
              }}
              onApply={(value) => {
                updateTypeFilter(value.type);
                updateClubFilter(value.club);
                updateTierFilter(value.tier);
                setHideCompleted(value.hide);
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              {focusedAchievement ? (
                <Badge className="border-[var(--status-information-border)] bg-[var(--status-information-surface)] text-[var(--status-information-foreground)] hover:bg-[var(--status-information-surface)]">
                  Focused unlock: {focusedAchievement.displayName}
                </Badge>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant={!hideCompleted && statusFilter === "unlocked" ? "default" : "outline"}
                onClick={showUnlockedAchievements}
              >
                Unlocked
                <span className="ml-1 text-xs opacity-70">
                  {data.unlockedCount}/{data.unlockedCount}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={!hideCompleted && statusFilter === "all" ? "default" : "outline"}
                onClick={showAllAchievements}
              >
                All
                <span className="ml-1 text-xs opacity-70">
                  {data.unlockedCount}/{data.totalCount}
                </span>
              </Button>
              {isFiltered ? (
                <Button type="button" size="sm" variant="ghost" onClick={clearFilters}>
                  <RotateCcw className="size-4" />
                  Reset
                </Button>
              ) : null}
              <span className="text-sm text-muted-foreground">
                Showing {shownAchievements.length.toLocaleString("en-GB")} of{" "}
                {filteredAchievements.length.toLocaleString("en-GB")}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            {remainingFilteredAchievementCount > 0 ? (
              <div className="apple-panel mb-4 px-3 py-2 text-sm text-muted-foreground">
                Showing {shownAchievements.length.toLocaleString("en-GB")} of{" "}
                {filteredAchievements.length.toLocaleString("en-GB")} matching achievements.
              </div>
            ) : null}

            <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
              {shownAchievements.map((achievement) => (
                <AchievementCard
                  key={achievement.id}
                  achievement={achievement}
                  focused={achievement.id === focusedAchievementId}
                />
              ))}
            </div>

            {remainingFilteredAchievementCount > 0 ? (
              <div className="mt-4 flex flex-col gap-2 rounded-xl border border-dashed border-border bg-muted/35 p-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                <span>
                  {remainingFilteredAchievementCount.toLocaleString("en-GB")} more achievement
                  {remainingFilteredAchievementCount === 1 ? "" : "s"} available.
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setCatalogueLimit((current) =>
                        Math.min(filteredAchievements.length, current + cataloguePageSize),
                      )
                    }
                  >
                    Show {Math.min(cataloguePageSize, remainingFilteredAchievementCount)} more
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setCatalogueLimit(filteredAchievements.length)}
                  >
                    Show all
                  </Button>
                </div>
              </div>
            ) : null}

            {shownAchievements.length === 0 ? (
              <EmptyState title="No achievements match this filter" />
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export function AchievementUnlockCalendar({
  calendar,
  monthKey,
  selectedDay,
  onMonthChange,
  onSelectedDayChange,
}: {
  calendar: UnlockCalendar;
  monthKey: string;
  selectedDay: string | null;
  onMonthChange: (monthKey: string) => void;
  onSelectedDayChange: (dayKey: string) => void;
}) {
  const selectedAchievements = selectedDay ? (calendar.byDay.get(selectedDay) ?? []) : [];
  const selectedXp = selectedAchievements.reduce(
    (total, achievement) => total + achievement.xpAwarded,
    0,
  );
  const cells = buildCalendarCells(monthKey, calendar.byDay, selectedDay);

  return (
    <Card className="premium-card">
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle>Unlock calendar</CardTitle>
            <CardDescription>Select a day to see which achievements were unlocked.</CardDescription>
          </div>
          <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
            <CalendarDays className="size-5" />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className={boardStyles.mobile}>
          <label className="mb-3 grid gap-2 text-sm font-medium">
            Select unlock date
            <Input
              type="date"
              value={selectedDay ?? ""}
              onChange={(event) => {
                if (event.target.value) {
                  onSelectedDayChange(event.target.value);
                  onMonthChange(event.target.value.slice(0, 7));
                }
              }}
            />
          </label>
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-[0.85fr_1.15fr]">
          <section
            className={`${boardStyles.desktop} rounded-xl border bg-muted/20 p-3`}
            aria-label="Achievement calendar month"
            data-achievement-calendar-month
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Previous month"
                onClick={() => onMonthChange(addMonths(monthKey, -1))}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <p className="text-sm font-semibold">{formatMonthLabel(monthKey)}</p>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Next month"
                onClick={() => onMonthChange(addMonths(monthKey, 1))}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>

            <div
              className="pb-2 text-center text-[11px] font-medium uppercase tracking-normal text-muted-foreground"
              style={calendarGridStyle}
            >
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div style={calendarGridStyle}>
              {cells.map((cell) => (
                <Button
                  key={cell.dayKey}
                  type="button"
                  variant={cell.isSelected ? "default" : "outline"}
                  onClick={() => onSelectedDayChange(cell.dayKey)}
                  className={cn(
                    "h-auto w-full flex-col gap-0 rounded-lg p-0 text-sm shadow-none",
                    !cell.isSelected && cell.unlockCount > 0
                      ? "border-primary/35 bg-primary/10 text-foreground hover:bg-primary/15"
                      : "",
                    !cell.isCurrentMonth &&
                      !cell.isSelected &&
                      "bg-muted/45 text-muted-foreground hover:bg-muted/70",
                  )}
                  style={calendarCellStyle}
                  aria-pressed={cell.isSelected}
                  aria-label={`${formatDayLabel(cell.dayKey)}: ${cell.unlockCount} achievement${cell.unlockCount === 1 ? "" : "s"} unlocked`}
                  data-achievement-calendar-day
                >
                  <span className="font-medium">{cell.dayNumber}</span>
                  {cell.unlockCount > 0 ? (
                    <Badge
                      variant={cell.isSelected ? "secondary" : "default"}
                      className="mt-0.5 h-4 min-w-4 justify-center rounded-full px-1 text-[10px] leading-4"
                    >
                      {cell.unlockCount}
                    </Badge>
                  ) : null}
                </Button>
              ))}
            </div>
          </section>

          <section
            className="rounded-xl border bg-muted/20 p-3"
            aria-label="Selected achievement calendar day"
            data-achievement-calendar-detail
          >
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold">
                  {selectedDay ? formatSelectedDayLabel(selectedDay) : "No day selected"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {selectedAchievements.length > 0
                    ? `${selectedAchievements.length.toLocaleString("en-GB")} unlocks, ${selectedXp.toLocaleString("en-GB")} XP`
                    : "Choose a marked day from the calendar."}
                </p>
              </div>
              {calendar.latestDay ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onSelectedDayChange(calendar.latestDay as string);
                    onMonthChange(monthKeyFromDayKey(calendar.latestDay as string));
                  }}
                >
                  Latest day
                </Button>
              ) : null}
            </div>

            {selectedAchievements.length > 0 ? (
              <div
                aria-label="Selected calendar day achievements"
                className="space-y-2 overflow-y-auto pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{ maxHeight: "28rem" }}
                tabIndex={0}
              >
                {selectedAchievements.map((achievement) => (
                  <CalendarUnlockItem key={achievement.id} achievement={achievement} />
                ))}
              </div>
            ) : (
              <div className="rounded-lg bg-muted/45 p-5 text-sm text-muted-foreground ring-1 ring-border">
                No achievements unlocked on this day.
              </div>
            )}
          </section>
        </div>
      </CardContent>
    </Card>
  );
}

type TrophyTierSummary = {
  id: AchievementTier;
  label: string;
  total: number;
  unlocked: number;
  completion: number;
};

export function TrophyTierFilter({
  onValueChange,
  tiers,
  value,
}: {
  onValueChange: (value: string) => void;
  tiers: TrophyTierSummary[];
  value: string;
}) {
  const ready = useClientReady();
  return (
    <section
      className={cabinet.case}
      aria-label="Trophy tier progress"
      data-mobile-preserve-dark
      data-trophy-tier-section
    >
      <ToggleGroup
        type="single"
        value={value === "all" ? "" : value}
        onValueChange={(tier) => onValueChange(tier || "all")}
        disabled={!ready}
        aria-label="Filter trophy cabinet by tier"
        className={cabinet.shelf}
        spacing={0}
        data-trophy-tier-filter
      >
        {tiers.map((tier) => (
          <ToggleGroupItem
            key={tier.id}
            value={tier.id}
            aria-label={`Show ${tier.label} achievements, ${tier.unlocked} of ${tier.total} unlocked, ${tier.completion}%`}
            className={cabinet.item}
            data-earned={tier.unlocked > 0}
          >
            <span className={cabinet.stage}>
              <TrophyCup tier={tier.id} />
            </span>
            <span className={cabinet.name}>{tier.label}</span>
            <span className={cabinet.count}>
              {!tier.unlocked && <Lock aria-hidden />}
              {tier.unlocked.toLocaleString("en-GB")} / {tier.total.toLocaleString("en-GB")}
            </span>
            <span className={cabinet.track}>
              <span style={{ width: tier.completion + "%" }} />
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </section>
  );
}

function TrophySpotlight({
  achievements,
  tier,
  onCatalogue,
}: {
  achievements: AchievementView[];
  tier: string;
  onCatalogue: () => void;
}) {
  const ready = useClientReady();
  const awards = tier === "all" ? achievements : achievements.filter((a) => a.tier === tier);
  const [selected, setSelected] = useState(0);
  const index = selected < awards.length ? selected : 0;
  const award = awards[index];
  const title = tier === "all" ? "" : tierLabels[tier as AchievementTier] + " ";
  return (
    <div className="space-y-2" data-trophy-spotlight>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <span className="text-sm font-medium">
          {title}Trophies{" "}
          {award ? (
            <span className="text-muted-foreground tabular-nums">
              · {index + 1} of {awards.length}
            </span>
          ) : null}
        </span>
        {awards.length > 1 && (
          <div className="flex gap-1">
            <Button
              type="button"
              size="icon"
              className="size-11"
              variant="outline"
              disabled={!ready}
              aria-label="Previous trophy"
              onClick={() => setSelected((index + awards.length - 1) % awards.length)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              type="button"
              size="icon"
              className="size-11"
              variant="outline"
              disabled={!ready}
              aria-label="Next trophy"
              onClick={() => setSelected((index + 1) % awards.length)}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        )}
      </div>
      <div aria-live="polite" aria-atomic="true">
        {award ? (
          <Dialog key={award.id}>
            <DialogTrigger asChild>
              <button
                type="button"
                disabled={!ready}
                data-trophy-detail={award.id}
                className="focus-aaa flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border bg-muted/30 p-3 text-left hover:bg-muted"
              >
                <span className="min-w-0 space-y-1">
                  <span className="block text-sm font-semibold [overflow-wrap:anywhere]">
                    {award.displayName}
                  </span>
                  <span className="block text-xs leading-5 text-muted-foreground">
                    {tierLabels[award.tier]} · {award.xpAwarded.toLocaleString("en-GB")} XP
                    {award.unlockedAt ? " · " + formatUnlockDate(award.unlockedAt) : ""}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0" />
              </button>
            </DialogTrigger>
            <AchievementDetails achievement={award} />
          </Dialog>
        ) : (
          <p className="text-sm leading-6 text-muted-foreground">
            No {title.toLowerCase()}trophies earned yet. View the targets in the catalogue.
          </p>
        )}
      </div>
      <Button asChild variant="link" className="min-h-11 px-0">
        <a href="#award-catalogue" onClick={onCatalogue}>
          View {title || "all "}achievements <ChevronRight aria-hidden />
        </a>
      </Button>
    </div>
  );
}

function MobileAchievementTabs({
  tab,
  onTabChange,
}: {
  tab: MobileAchievementTab;
  onTabChange: (tab: MobileAchievementTab) => void;
}) {
  return (
    <nav
      aria-label="Achievement views"
      className="sticky top-[4.75rem] z-30 -mx-1 overflow-x-auto px-1 py-1"
    >
      <ToggleGroup
        type="single"
        value={tab}
        onValueChange={(value) => {
          if (value) {
            onTabChange(value as MobileAchievementTab);
          }
        }}
        variant="outline"
        aria-label="Achievement view"
        className="w-max min-w-full justify-start bg-background/90 p-1 backdrop-blur"
        data-achievement-view-tabs
      >
        {mobileAchievementTabs.map((item) => (
          <ToggleGroupItem
            key={item.id}
            value={item.id}
            className="min-h-10 rounded-full px-3 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            {item.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </nav>
  );
}

function NextUnlockCard({
  achievement,
  totalXp,
  unlockedCount,
  totalCount,
}: {
  achievement: AchievementView | null;
  totalXp: number;
  unlockedCount: number;
  totalCount: number;
}) {
  return (
    <Card className="premium-card">
      <CardHeader>
        <CardDescription>Next unlock</CardDescription>
        <CardTitle className="text-2xl tracking-normal">
          {achievement ? achievement.displayName : "Start earning XP"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {achievement ? (
          <>
            <p className="text-sm leading-6 text-muted-foreground">
              {achievement.displayDescription}
            </p>
            {achievement.progressPercent !== null ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{achievement.progressLabel ?? "Progress"}</span>
                  <span>{achievement.progressPercent}%</span>
                </div>
                <Progress value={achievement.progressPercent} />
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-sm leading-6 text-muted-foreground">
            Import sessions or save rounds to unlock the first badges.
          </p>
        )}
        <div className="grid grid-cols-3 gap-2">
          <Metric label="XP" value={totalXp.toLocaleString("en-GB")} />
          <Metric label="Unlocked" value={`${unlockedCount}/${totalCount}`} />
          <Metric label="Reward" value={achievement ? `${achievement.xp} XP` : "--"} />
        </div>
        <Button asChild className="w-full" data-primary-action>
          <Link href={achievement ? "/today" : "/import"} prefetch={false}>
            {achievement ? "Open today's practice" : "Import data"}
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function CalendarUnlockItem({ achievement }: { achievement: AchievementView }) {
  return (
    <div className="apple-panel-strong p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold leading-5">{achievement.displayName}</p>
            <Badge className={cn("border", tierStyles[achievement.tier])}>
              {tierLabels[achievement.tier]}
            </Badge>
          </div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {achievement.displayDescription}
          </p>
        </div>
        <span className="shrink-0 text-sm font-semibold text-[var(--status-success-foreground)]">
          {achievement.xpAwarded.toLocaleString("en-GB")} XP
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{formatUnlockDate(achievement.unlockedAt, true)}</span>
        {achievement.source?.href ? (
          <Link
            href={achievement.source.href}
            className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
          >
            Open source
            <ExternalLink className="size-3.5" />
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function RecentUnlock({
  achievement,
  presentation,
}: {
  achievement: AchievementView;
  presentation: "companion" | "workbench";
}) {
  const source = achievement.source;

  return (
    <div className="apple-panel-strong p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold leading-5">{achievement.displayName}</p>
            <Badge className={cn("border", tierStyles[achievement.tier])}>
              {tierLabels[achievement.tier]}
            </Badge>
          </div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {achievement.displayDescription}
          </p>
        </div>
        <div className="shrink-0 text-left text-xs text-muted-foreground sm:text-right">
          <div className="flex items-center gap-1 sm:justify-end">
            <CalendarDays className="size-3.5" />
            <span>{formatUnlockDate(achievement.unlockedAt)}</span>
          </div>
          <p className="mt-1 font-medium text-foreground">
            {achievement.xpAwarded.toLocaleString("en-GB")} XP
          </p>
        </div>
      </div>

      {presentation === "companion" ? (
        <Accordion type="single" collapsible className="mt-3">
          <AccordionItem
            value={`recent-unlock-evidence-${achievement.id}`}
            className="overflow-hidden rounded-lg border bg-background/80 px-3"
          >
            <AccordionTrigger className="min-h-11 py-2 text-left hover:no-underline">
              <span className="grid min-w-0 gap-0.5 text-left">
                <span className="text-sm font-medium">Evidence</span>
                <span className="text-xs font-normal leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                  {source ? sourceLabel(source.kind) : "No source evidence stored"}
                </span>
              </span>
            </AccordionTrigger>
            <AccordionContent className="pb-3 pt-1">
              <RecentUnlockEvidence achievement={achievement} source={source} />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      ) : (
        <div className="mt-3 rounded-lg bg-background/80 px-3 py-2 ring-1 ring-border">
          <RecentUnlockEvidence achievement={achievement} source={source} />
        </div>
      )}
    </div>
  );
}

function RecentUnlockEvidence({
  achievement,
  source,
}: {
  achievement: AchievementView;
  source: AchievementView["source"];
}) {
  if (!source) {
    return (
      <p className="text-sm text-muted-foreground">
        Source evidence was not recorded for this older unlock.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-normal text-muted-foreground">
            {sourceLabel(source.kind)}
          </p>
          <p className="mt-0.5 text-sm font-medium [overflow-wrap:anywhere]">{source.title}</p>
          <p className="text-xs leading-5 text-muted-foreground">{source.detail}</p>
        </div>
        {source.href ? (
          <Link
            href={source.href}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-medium text-foreground hover:bg-muted lg:h-8 lg:min-h-0"
          >
            Open source
            <ExternalLink className="size-3.5" />
          </Link>
        ) : null}
      </div>
      {source.stats.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {source.stats.map((stat) => (
            <span
              key={`${achievement.id}-${stat.label}`}
              className="inline-flex min-h-7 items-center gap-1 rounded-lg bg-muted/70 px-2 text-xs ring-1 ring-border"
            >
              <span className="text-muted-foreground">{stat.label}</span>
              <span className="font-medium">{stat.value}</span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function AchievementCard({
  achievement,
  focused,
}: {
  achievement: AchievementView;
  focused: boolean;
}) {
  const openRecord =
    focused &&
    achievement.unlocked &&
    Boolean(achievement.source?.personalBest || achievement.source?.recordedBestOnly);
  return (
    <Dialog key={openRecord ? "record" : "catalogue"} defaultOpen={openRecord}>
      <DialogTrigger asChild>
        <button
          type="button"
          id={achievementDomId(achievement.id)}
          data-achievement-catalogue-item
          className={cn(
            "min-h-40 w-full cursor-pointer flex flex-col border rounded-xl items-stretch justify-between bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-muted/20",
            achievement.unlocked ? "border-[var(--status-success-border)]" : "border-border",
            focused && "ring-2 ring-ring/40",
          )}
        >
          <AchievementCardBody achievement={achievement} />
        </button>
      </DialogTrigger>
      <AchievementDetails achievement={achievement} />
    </Dialog>
  );
}

function AchievementDetails({ achievement }: { achievement: AchievementView }) {
  return (
    <DialogContent className={achievement.source?.personalBest ? "sm:max-w-lg" : undefined}>
      <DialogHeader className="pr-9">
        <DialogTitle>{achievement.displayName}</DialogTitle>
        <DialogDescription>{achievement.displayDescription}</DialogDescription>
      </DialogHeader>
      {achievement.unlocked && achievement.source?.personalBest ? (
        <PersonalBestReveal pair={achievement.source.personalBest} award />
      ) : (
        <AchievementCardBody achievement={achievement} />
      )}
      <p className="text-sm">
        Category: {categoryLabels[achievement.category] ?? achievement.category} ·{" "}
        {achievement.unlocked
          ? `Unlocked ${formatUnlockDate(achievement.unlockedAt)}`
          : "Locked: target not yet reached"}
      </p>
      {achievement.unlocked ? (
        <RecentUnlockEvidence achievement={achievement} source={achievement.source} />
      ) : null}
    </DialogContent>
  );
}

function AchievementCardBody({ achievement }: { achievement: AchievementView }) {
  return (
    <>
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <AchievementBadgeIcon achievement={achievement} />
          <Badge className={cn("border", tierStyles[achievement.tier])}>
            {tierLabels[achievement.tier]}
          </Badge>
        </div>
        <div>
          <p className="text-base font-semibold leading-6">{achievement.displayName}</p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {achievement.displayDescription}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {achievement.unlocked ? (
          <div className="flex items-center justify-between rounded-lg border border-[var(--status-success-border)] bg-[var(--status-success-surface)] px-3 py-2 text-sm text-[var(--status-success-foreground)]">
            <span>Unlocked</span>
            <span>{achievement.xpAwarded.toLocaleString("en-GB")} XP</span>
          </div>
        ) : achievement.progressPercent !== null ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Locked · {achievement.progressLabel ?? "Next unlock"}</span>
              <span>{achievement.progressPercent}%</span>
            </div>
            <Progress value={achievement.progressPercent} />
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
            <span>{categoryLabels[achievement.category] ?? achievement.category}</span>
            <span>{achievement.xp} XP</span>
          </div>
        )}
      </div>
    </>
  );
}

function AchievementBadgeIcon({ achievement }: { achievement: AchievementView }) {
  const locked = achievement.hidden && !achievement.unlocked;
  const color =
    achievement.tier === "diamond"
      ? "#4f46e5"
      : achievement.tier === "platinum"
        ? "#0891b2"
        : achievement.tier === "gold"
          ? "#d97706"
          : achievement.tier === "silver"
            ? "#64748b"
            : "#b45309";

  return (
    <div
      className={cn(
        "grid size-12 shrink-0 place-items-center rounded-xl border border-white/80 bg-white shadow-sm",
        achievement.unlocked ? "ring-2 ring-[var(--status-success-border)]" : "opacity-85",
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="size-10">
        <path
          d="M32 5 L51 15 V30 C51 44 42 55 32 59 C22 55 13 44 13 30 V15 Z"
          fill={locked ? "#e5e7eb" : color}
          opacity={achievement.unlocked ? "0.92" : "0.72"}
        />
        <circle cx="32" cy="31" r="12" fill="white" opacity="0.86" />
        {locked ? (
          <Lock x="25" y="24" width="14" height="14" color="#71717a" />
        ) : achievement.unlocked ? (
          <CheckCircle2 x="23" y="22" width="18" height="18" color={color} />
        ) : (
          <Award x="23" y="22" width="18" height="18" color={color} />
        )}
      </svg>
    </div>
  );
}

function sourceLabel(kind: NonNullable<AchievementView["source"]>["kind"]) {
  if (kind === "shot") {
    return "Source shot";
  }

  if (kind === "round") {
    return "Source round";
  }

  if (kind === "session") {
    return "Source session";
  }

  if (kind === "stock") {
    return "Stock yardage";
  }

  if (kind === "progress") {
    return "Progress source";
  }

  if (kind === "speed") {
    return "Speed session";
  }

  return "Source data";
}

function Metric({ label, value, dark = false }: { label: string; value: string; dark?: boolean }) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-lg border p-2 sm:p-3",
        dark ? "border-white/10 bg-white/5" : "bg-card",
      )}
    >
      <p
        className={cn(
          "text-xs font-medium leading-4",
          dark ? "text-zinc-300" : "text-muted-foreground",
        )}
      >
        {label}
      </p>
      <p className="mt-1 flex min-w-0 items-center gap-2 text-base font-semibold tracking-normal sm:text-2xl">
        {label === "Catalog" ? <Trophy className="size-5 text-amber-500" /> : null}
        <span className="min-w-0 whitespace-nowrap">{value}</span>
      </p>
    </div>
  );
}

function clubSortValue(clubType: string) {
  const index = clubOrder.indexOf(clubType);
  return index === -1 ? clubOrder.length : index;
}

type UnlockCalendar = {
  byDay: Map<string, AchievementView[]>;
  latestDay: string | null;
};

type CalendarCell = {
  dayKey: string;
  dayNumber: number;
  unlockCount: number;
  isCurrentMonth: boolean;
  isSelected: boolean;
};

function buildUnlockCalendar(achievements: AchievementView[]): UnlockCalendar {
  const byDay = new Map<string, AchievementView[]>();

  for (const achievement of achievements) {
    const unlockedDate = unlockedDateForAchievement(achievement);

    if (!unlockedDate) {
      continue;
    }

    const dayKey = unlockDayKey(unlockedDate);
    const dayAchievements = byDay.get(dayKey) ?? [];
    dayAchievements.push(achievement);
    byDay.set(dayKey, dayAchievements);
  }

  for (const dayAchievements of byDay.values()) {
    dayAchievements.sort((left, right) => unlockTime(right) - unlockTime(left));
  }

  const latestDay = latestUnlockedDayFromAchievements(achievements);

  return { byDay, latestDay };
}

function buildCalendarCells(
  monthKey: string,
  achievementsByDay: Map<string, AchievementView[]>,
  selectedDay: string | null,
): CalendarCell[] {
  const firstOfMonth = parseDayKey(`${monthKey}-01`);
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(firstOfMonth);
  gridStart.setDate(firstOfMonth.getDate() - startOffset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    const dayKey = dayKeyFromDate(date);

    return {
      dayKey,
      dayNumber: date.getDate(),
      unlockCount: achievementsByDay.get(dayKey)?.length ?? 0,
      isCurrentMonth: monthKeyFromDayKey(dayKey) === monthKey,
      isSelected: dayKey === selectedDay,
    };
  });
}

function latestUnlockedDayFromAchievements(achievements: AchievementView[]) {
  let latestTime = Number.NEGATIVE_INFINITY;
  let latestDay: string | null = null;

  for (const achievement of achievements) {
    const unlockedDate = unlockedDateForAchievement(achievement);

    if (!unlockedDate) {
      continue;
    }

    const time = unlockedDate.getTime();

    if (time > latestTime) {
      latestTime = time;
      latestDay = unlockDayKey(unlockedDate);
    }
  }

  return latestDay;
}

function unlockedDateForAchievement(achievement: AchievementView) {
  if (!achievement.unlockedAt) {
    return null;
  }

  const date = new Date(achievement.unlockedAt);
  return Number.isNaN(date.getTime()) ? null : date;
}

function unlockTime(achievement: AchievementView) {
  const date = unlockedDateForAchievement(achievement);
  return date?.getTime() ?? 0;
}

function dayKeyFromDate(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function monthKeyFromDayKey(dayKey: string) {
  return dayKey.slice(0, 7);
}

function parseDayKey(dayKey: string) {
  const [year = "1970", month = "01", day = "01"] = dayKey.split("-");
  return new Date(Number(year), Number(month) - 1, Number(day));
}

function addMonths(monthKey: string, amount: number) {
  const date = parseDayKey(`${monthKey}-01`);
  date.setMonth(date.getMonth() + amount);
  return monthKeyFromDayKey(dayKeyFromDate(date));
}

function formatMonthLabel(monthKey: string) {
  const date = parseDayKey(`${monthKey}-01`);
  return `${monthNames[date.getMonth()]} ${date.getFullYear()}`;
}

function formatSelectedDayLabel(dayKey: string) {
  const date = parseDayKey(dayKey);
  return `${weekdayNames[date.getDay()]}, ${date.getDate()} ${monthNames[date.getMonth()]} ${date.getFullYear()}`;
}

function formatDayLabel(dayKey: string) {
  const date = parseDayKey(dayKey);
  return `${shortWeekdayNames[date.getDay()]}, ${String(date.getDate()).padStart(2, "0")} ${shortMonthNames[date.getMonth()]} ${date.getFullYear()}`;
}
