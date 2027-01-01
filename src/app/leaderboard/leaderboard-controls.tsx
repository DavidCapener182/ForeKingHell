"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ResponsiveDetailPanel } from "@/components/app/responsive-detail-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useClientReady } from "@/hooks/use-client-ready";
import { SlidersHorizontal } from "lucide-react";
export function LeaderboardPlayerControls({
  activeTab,
  period,
  monthLabel,
  provider,
  verification,
  query,
  resultCount,
  sort,
  dir,
}: {
  activeTab: "friends" | "monthly" | "public";
  period: "all-time" | "monthly";
  monthLabel: string;
  provider: string;
  verification: string;
  query: string;
  resultCount: number;
  sort: string;
  dir: string;
}) {
  const router = useRouter();
  const ready = useClientReady();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({
    tab: activeTab,
    period,
    provider,
    verification,
    q: query,
    sort,
    dir,
  });
  function apply(reset = false) {
    const url = new URLSearchParams(window.location.search);
    const next = reset
      ? { tab: "friends", period: "all-time", provider: "all", verification: "all", q: "" }
      : draft;
    for (const [key, value] of Object.entries(next)) {
      if (!value || value === "all") url.delete(key);
      else url.set(key, value);
    }
    if (reset) {
      url.delete("sort");
      url.delete("dir");
    }
    setOpen(false);
    router.push(`/leaderboard?${url}`);
  }
  const fields = (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      {(
        [
          [
            "sort",
            "Sort by",
            [
              ["rank", "Rank"],
              ["player", "Player"],
              ["total-xp", "Total XP"],
              ["monthly-xp", "Monthly XP"],
              ["monthly-shots", "Monthly shots"],
              ["best-round", "Best round"],
              ["longest-drive", "Longest drive"],
              ["source", "Source"],
            ],
          ],
          [
            "dir",
            "Order",
            [
              ["asc", "Ascending"],
              ["desc", "Descending"],
            ],
          ],
          [
            "tab",
            "Scope",
            [
              ["friends", "Friends"],
              ["public", "Global"],
            ],
          ],
          [
            "period",
            "Period",
            [
              ["all-time", "All time"],
              ["monthly", monthLabel],
            ],
          ],
          [
            "provider",
            "Source",
            [
              ["all", "All sources"],
              ["espn", "ESPN"],
              ["rapsodo", "Rapsodo file"],
              ["rapsodo_cloud", "Rapsodo Cloud"],
              ["manual", "Manual"],
            ],
          ],
          [
            "verification",
            "Evidence",
            [
              ["all", "All evidence"],
              ["verified", "Verified only"],
              ["manual", "Manual only"],
            ],
          ],
        ] as const
      ).map(([key, label, options]) => (
        <label key={key} className="grid min-w-0 gap-1 text-sm font-medium">
          {label}
          <select
            disabled={!ready}
            aria-label={`Leaderboard ${label.toLowerCase()}`}
            className="min-h-11 w-full min-w-0 rounded-lg border bg-background px-3"
            value={draft[key]}
            onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
          >
            {options.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
  const count = [
    period !== "all-time",
    provider !== "all",
    verification !== "all",
    query.trim(),
    sort !== "rank" || dir !== "asc",
  ].filter(Boolean).length;
  return (
    <section
      className="flex min-w-0 items-center justify-between gap-3"
      data-leaderboard-player-controls
    >
      <p role="status" className="min-w-0 break-words text-sm">
        <span className="font-semibold">
          {activeTab === "public" ? "Global" : "Friends"} ·{" "}
          {period === "monthly" ? monthLabel : "All time"}
        </span>
        <span className="block text-muted-foreground sm:ml-2 sm:inline">
          {resultCount} {resultCount === 1 ? "golfer" : "golfers"} ·{" "}
          {period === "monthly" ? "Monthly" : "Total"} XP
          {query && <> · “{query}”</>}
        </span>
      </p>
      <ResponsiveDetailPanel
        open={open}
        onOpenChange={(next) => {
          if (next)
            setDraft({ tab: activeTab, period, provider, verification, q: query, sort, dir });
          setOpen(next);
        }}
        trigger={
          <Button type="button" variant="outline" disabled={!ready} className="min-h-11">
            <SlidersHorizontal aria-hidden /> Filters{count > 0 ? " (" + count + ")" : ""}
          </Button>
        }
        title="Leaderboard filters"
        description="Search keeps original ranks. Source and evidence refine the shot data shown alongside XP."
        footer={
          <div className="flex flex-wrap gap-2">
            <Button type="submit" form="board-filters" className="min-h-11 flex-1">
              Apply filters
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => apply(true)}
            >
              Clear all
            </Button>
          </div>
        }
      >
        <form
          id="board-filters"
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
          className="grid gap-4 py-3"
        >
          <label className="grid gap-1 text-sm font-medium">
            Search golfers
            <Input
              value={draft.q}
              onChange={(event) => setDraft({ ...draft, q: event.target.value })}
              placeholder="Name in loaded standings"
              className="min-h-11"
            />
          </label>
          {fields}
          {draft.tab === "public" && (
            <p className="text-sm text-muted-foreground">
              Global results cover up to 100 public profile candidates.
            </p>
          )}
        </form>
      </ResponsiveDetailPanel>
    </section>
  );
}
