"use client";

import { ShotFlight } from "@/components/visuals/shot-flight";
import { flightProfile } from "@/lib/shot-flight";
import ClubDeliveryChart, {
  formatSignedDegrees,
} from "@/components/visuals/face-path-delivery-chart";
import { useEffect, useRef, useState } from "react";
import { Ban, RotateCcw, Trash2, X } from "lucide-react";

import { ClubCorrection } from "@/app/shots/club-correction";
import { ShotDeleteButton, ShotReviewButton } from "@/app/shots/shot-review-controls";
import {
  SelectedShotDetail,
  type ShotMasterDetailRow,
} from "@/app/shots/shots-master-detail-table";
import type { TodayChartShot } from "@/app/today/today-shot-types";
import { Button } from "@/components/ui/button";
import { isRestorableShotReviewStatus } from "@/lib/shot-review";
import { cn } from "@/lib/utils";

export function TodaySelectedShotRail({
  shot,
  onClose,
  correctionClubs = [],
  comparison,
  embedded = false,
  comparing = false,
}: {
  shot: TodayChartShot;
  comparison?: React.ReactNode;
  embedded?: boolean;
  comparing?: boolean;
  onClose: () => void;
  correctionClubs?: Array<{ value: string; label: string }>;
}) {
  const detail = shot.detail ?? null;

  const deleteSlot = useRef<HTMLDivElement>(null);
  const [deleteSlotInView, setDeleteSlotInView] = useState(false);

  useEffect(() => {
    const slot = deleteSlot.current;
    if (embedded || !slot || typeof IntersectionObserver === "undefined") return;

    // Keep the same guarded action reachable even if the chart is already partly scrolled.
    const observer = new IntersectionObserver(
      ([entry]) => setDeleteSlotInView(entry.intersectionRatio >= 0.99),
      { threshold: [0, 0.99], rootMargin: "-4px 0px -4px 0px" },
    );
    observer.observe(slot);
    return () => observer.disconnect();
  }, [detail?.canDeletePermanently, embedded]);

  const deleteAction = detail?.canDeletePermanently ? (
    <div
      ref={deleteSlot}
      className="shrink-0 @min-[64rem]/today-charts:min-h-14 @min-[64rem]/today-charts:px-3 @min-[64rem]/today-charts:py-1.5"
    >
      <div
        key={detail.id}
        role="group"
        aria-label="Selected chart shot action"
        data-today-quick-delete={detail.id}
        className={cn(
          "fixed inset-x-3 bottom-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))] z-30 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border bg-card p-2 text-card-foreground shadow-lg sm:left-auto sm:right-4 sm:max-w-sm",
          embedded && "static grid-cols-1 border-0 shadow-none sm:max-w-none",
          deleteSlotInView &&
            "@min-[64rem]/today-charts:static @min-[64rem]/today-charts:grid-cols-1 @min-[64rem]/today-charts:border-0 @min-[64rem]/today-charts:p-0 @min-[64rem]/today-charts:shadow-none",
        )}
      >
        <span
          className={cn(
            "min-w-0 break-words px-1 text-sm font-semibold",
            embedded && "hidden",
            deleteSlotInView && "@min-[64rem]/today-charts:hidden",
          )}
        >
          {detail.clubLabel} · shot {detail.shotNumberLabel ?? shot.shotNumber ?? "—"}
        </span>
        <ShotDeleteButton
          shotId={detail.id}
          onComplete={onClose}
          trigger={
            <Button type="button" variant="destructive" className="min-h-11 gap-2">
              <Trash2 className="size-4" aria-hidden />
              Delete shot permanently
            </Button>
          }
        />
      </div>
    </div>
  ) : null;

  return (
    <section
      aria-label="Selected chart shot details"
      data-today-selected-shot={shot.id}
      className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-sm lg:col-span-2 @min-[64rem]/today-charts:sticky @min-[64rem]/today-charts:top-4 @min-[64rem]/today-charts:col-span-1 @min-[64rem]/today-charts:flex @min-[64rem]/today-charts:max-h-[min(42rem,calc(100dvh-2rem))] @min-[64rem]/today-charts:flex-col"
    >
      {!embedded && (
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-primary">
              Selected shot
            </p>
            <h3 className="mt-1 break-words text-base font-semibold text-foreground">
              {detail?.clubLabel ?? shot.clubLabel} · shot{" "}
              {detail?.shotNumberLabel ?? shot.shotNumber ?? "--"}
            </h3>
            <p className="mt-0.5 break-words text-xs text-muted-foreground">
              {detail?.shotAtLabel ?? "Today"} · {detail?.fileNameLabel ?? "Measured session"}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            aria-label="Close selected shot details"
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </header>
      )}

      {!embedded && deleteAction}
      <div
        data-today-selected-shot-body
        className="contents @min-[64rem]/today-charts:block @min-[64rem]/today-charts:min-h-0 @min-[64rem]/today-charts:overflow-y-auto"
      >
        {comparison && <div className="border-b p-3">{comparison}</div>}
        <ShotRailBody
          comparing={comparing}
          key={shot.id}
          shot={shot}
          onClose={onClose}
          correctionClubs={correctionClubs}
        />
      </div>
      {embedded && deleteAction}
    </section>
  );
}

function ShotRailBody({
  comparing,
  shot,
  onClose,
  correctionClubs,
}: {
  shot: TodayChartShot;
  onClose: () => void;
  correctionClubs: Array<{ value: string; label: string }>;
  comparing: boolean;
}) {
  const [detailTab, setDetailTab] = useState<"overview" | "source" | "history">("overview");
  const flight = comparing ? null : flightProfile(shot, shot.clubLabel);
  const detail = shot.detail ?? null;
  const reviewLabel = detail ? selectedShotReviewLabel(detail.reviewStatus) : "Exclude from stats";
  return (
    <>
      {flight && <ShotFlight key={shot.id} profile={flight} />}
      {detail?.delivery?.path != null && (
        <details className="border-b p-4">
          <summary className="cursor-pointer font-semibold">
            Club delivery · shot {shot.shotNumber ?? "details"}
          </summary>
          <p className="my-2 text-sm">
            Path {formatSignedDegrees(detail.delivery.path)} · Face{" "}
            {formatSignedDegrees(detail.delivery.face)} ({detail.delivery.source}) · Face-to-path{" "}
            {formatSignedDegrees(detail.delivery.delta)}
            {detail.delivery.strike && " · Strike " + detail.delivery.strike}
          </p>
          <ClubDeliveryChart
            clubName={shot.clubLabel}
            clubPath={detail.delivery.path}
            faceAngle={detail.delivery.face}
            rows={[detail.delivery]}
          />
        </details>
      )}
      {detail ? (
        <>
          <div className="grid gap-2 border-b border-border bg-muted/15 p-4 sm:grid-cols-2 @min-[64rem]/today-charts:grid-cols-1">
            <ShotReviewButton
              shotId={detail.id}
              reviewStatus={detail.reviewStatus}
              trigger={
                <Button type="button" variant="outline" className="w-full justify-between">
                  {reviewLabel}
                  {isRestorableShotReviewStatus(detail.reviewStatus) ? (
                    <RotateCcw className="size-4" />
                  ) : (
                    <Ban className="size-4" />
                  )}
                </Button>
              }
            />
            {!detail.canDeletePermanently && (
              <div
                className="rounded-lg border border-border bg-background px-3 py-2 text-xs leading-5 text-muted-foreground sm:col-span-2 @min-[64rem]/today-charts:col-span-1"
                data-course-shot-delete-restricted
              >
                This course-managed shot can be excluded from stats here. Permanent deletion is only
                available in its course or round workflow so the score stays correct.
              </div>
            )}
          </div>
          {correctionClubs.length ? (
            <div className="border-b border-border p-4">
              <ClubCorrection shotId={shot.id} clubs={correctionClubs} />
            </div>
          ) : null}
          <SelectedShotDetail
            shot={detail}
            tab={detailTab}
            onTabChange={setDetailTab}
            compact
            onDeleteComplete={onClose}
            showActions={false}
          />
        </>
      ) : (
        <div className="grid gap-3 p-4">
          <div className="grid grid-cols-3 gap-2 text-sm">
            <Metric label="Carry" value={formatDistance(shot.carryYd)} />
            <Metric label="Apex" value={shot.apexFt === null ? "—" : shot.apexFt + " ft"} />
            <Metric
              label="Ball speed"
              value={shot.ballSpeedMph === null ? "—" : shot.ballSpeedMph + " mph"}
            />
            <Metric label="Launch angle" value={formatSignedDegrees(shot.launchAngleDeg)} />
            <Metric label="Total" value={formatDistance(shot.totalYd)} />
            <Metric label="Side" value={formatSide(shot.sideCarryYd)} />
          </div>
          <p className="text-sm leading-6 text-muted-foreground">
            Detailed source and review history are unavailable for this chart instance.
          </p>
        </div>
      )}
    </>
  );
}

function selectedShotReviewLabel(reviewStatus: ShotMasterDetailRow["reviewStatus"]) {
  if (reviewStatus === "suggested_exclusion") return "Keep in stats";
  if (isRestorableShotReviewStatus(reviewStatus)) return "Restore to stats";
  return "Exclude from stats";
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-semibold text-foreground">{value}</p>
    </div>
  );
}

function formatDistance(value: number | null) {
  return value === null ? "--" : `${Math.round(value * 10) / 10} yd`;
}

function formatSide(value: number | null) {
  if (value === null) return "--";
  if (value === 0) return "0 yd";
  return `${Math.abs(Math.round(value * 10) / 10)} yd ${value < 0 ? "L" : "R"}`;
}
