"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import type { CourseTwinManifest, CourseTwinHole } from "@/lib/course-twin-contract";
import type {
  CourseTwinStrategyClub,
  CourseTwinStrategyDocument,
} from "@/lib/course-twin-strategy";
import {
  mobileCourseTwinPlanOptions,
  mobilePlanHasMappedSurfaces,
  modelledHazardChance,
  type MobilePlanIntent,
} from "@/lib/course-twin-mobile-plan";
import { formatClubType } from "@/lib/club-format";
import styles from "./course-twin-overhead.module.css";

import { CourseTwinHoleMap } from "./course-twin-hole-map";

export function CourseTwinMobilePlan({
  manifest,
  hole,
  selectedIntent,
  allowCustomClub = true,
  onIntentChange,
}: {
  manifest: CourseTwinManifest;
  hole: CourseTwinHole;
  selectedIntent?: MobilePlanIntent;
  allowCustomClub?: boolean;
  onIntentChange?: (intent: MobilePlanIntent) => void;
}) {
  const [document, setDocument] = useState<CourseTwinStrategyDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [issue, setIssue] = useState<"bag" | "plan" | null>(null);
  const [localIntent, setIntent] = useState<MobilePlanIntent>("normal");
  const intent = selectedIntent ?? localIntent;
  const [customClub, setCustomClub] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(
      `/api/course-twins/${encodeURIComponent(manifest.course.id)}/strategy?holeNumber=${hole.holeNumber}&evidenceBasis=latest-reliable`,
      { cache: "no-store", signal: controller.signal },
    )
      .then(async (response) => {
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (response.status === 403 && data.code === "PLAN_REQUIRED") {
          setIssue("plan");
          setError("Hole 1 is free to plan. Pro unlocks the rest of the course.");
          return;
        }
        if (response.status === 422) {
          setIssue("bag");
          setError("Add five trusted full swings with carry and side readings for one club.");
          return;
        }
        if (
          !response.ok ||
          data.modelVersion !== "dispersion-monte-carlo-v1" ||
          data.holeNumber !== hole.holeNumber ||
          !Array.isArray(data.clubs)
        )
          throw new Error(data.error ?? "Strategy is unavailable for this hole.");
        if (!controller.signal.aborted) {
          setDocument(data);
          setError(null);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setError(
            error instanceof TypeError
              ? "Connect to load your latest bag evidence."
              : error instanceof Error
                ? error.message
                : "Strategy is unavailable.",
          );
      });
    return () => controller.abort();
  }, [manifest.course.id, hole.holeNumber, retry]);
  const mappedSurfaces = mobilePlanHasMappedSurfaces(manifest, hole.holeNumber);
  const options = document ? mobileCourseTwinPlanOptions(document) : null;
  const selected = customClub
    ? (document?.clubs.find((club) => club.clubId === customClub) ?? null)
    : (options?.[intent] ?? null);
  return (
    <div className={styles.planLayout}>
      <CourseTwinHoleMap manifest={manifest} hole={hole} clubs={document?.clubs} club={selected} />
      <section className={styles.planDecision} aria-label="Hole strategy">
        {selected && document && options ? (
          <>
            <div className={styles.planHeading} aria-live="polite">
              <div>
                <p>
                  {!mappedSurfaces
                    ? "Distance preview"
                    : customClub
                      ? "Your comparison"
                      : intent === "normal"
                        ? "Recommended"
                        : intent === "safe"
                          ? document.recommended &&
                            modelledHazardChance(selected) <
                              modelledHazardChance(document.recommended)
                            ? "Safer option"
                            : "Shorter option"
                          : "More distance"}
                </p>
                <h2>{formatClubType(selected.clubType)}</h2>
              </div>
              <div className={styles.metric}>
                <strong>{Math.round(selected.carryMedianYd)}</strong>
                <span>yd carry</span>
              </div>
              <div className={styles.metric}>
                <strong>{Math.round(selected.averageRemainingYd)}</strong>
                <span>yd leave</span>
              </div>
            </div>
            {mappedSurfaces && !selectedIntent && (
              <div className={styles.planOptions} role="group" aria-label="Strategy approach">
                {(["safe", "normal", "aggressive"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={!options[value]}
                    aria-pressed={!customClub && intent === value}
                    onClick={() => {
                      setIntent(value);
                      onIntentChange?.(value);
                      setCustomClub(null);
                    }}
                  >
                    {value === "safe" ? "Safe" : value === "normal" ? "Normal" : "Aggressive"}
                  </button>
                ))}
              </div>
            )}
            {allowCustomClub && (
              <PlanClubPicker
                document={document}
                selected={selected}
                onChange={setCustomClub}
                label={mappedSurfaces ? "Compare strategy club" : "Preview club"}
              />
            )}
            {mappedSurfaces ? (
              <div>
                <p className={styles.planAim}>
                  {Math.abs(selected.aimOffsetYd) < 1
                    ? "Aim on the mapped centre line"
                    : `Aim ${Math.round(Math.abs(selected.aimOffsetYd))} yd ${selected.aimOffsetYd > 0 ? "right" : "left"} of the mapped centre line`}
                </p>
                <PlanReason club={selected} />
              </div>
            ) : (
              <p className={styles.mapWarning}>
                Modelled spread and leave from the reference tee. Check the tee position and hazards
                on the course.
              </p>
            )}
            <details className={styles.planEvidence}>
              <summary>
                {selected.sampleSize} trusted shots · view evidence
                <ChevronDown aria-hidden />
              </summary>
              <p>
                Confidence · {selected.confidence.replaceAll("_", " ")}
                {selected.evidenceWindow?.lowCarryYd != null &&
                selected.evidenceWindow?.highCarryYd != null
                  ? ` · measured carry window ${Math.round(selected.evidenceWindow.lowCarryYd)}–${Math.round(selected.evidenceWindow.highCarryYd)} yd`
                  : ""}
              </p>
              <p>{document.disclosure}</p>
              <p>
                Latest reliable carry · same window as Bag.{" "}
                {selected.evidenceWindow?.lateralSampleSize ?? selected.sampleSize} measured side
                readings.
              </p>
              {selected.evidenceWindow?.latestShotAt ? (
                <p>
                  Latest trusted shot ·{" "}
                  {new Date(selected.evidenceWindow.latestShotAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              ) : null}
              {mappedSurfaces && !options.safe ? (
                <p>No shorter club has equal or lower modelled hazard exposure.</p>
              ) : null}
              {mappedSurfaces && !options.aggressive ? (
                <p>No longer measured club offers a shorter modelled leave.</p>
              ) : null}
              <p>
                The ellipse shows two standard deviations of simulated landings. The model sets a
                minimum spread. Actual results may vary.
              </p>
              <p>
                Targets use the mapped reference tee and centre line. Confirm actual tee position
                and conditions before playing.
              </p>
            </details>
          </>
        ) : (
          <div className={styles.planState} role="status">
            <h2>
              {issue === "plan"
                ? "Round plan · Pro"
                : issue === "bag"
                  ? "Build your bag"
                  : error
                    ? "Strategy unavailable"
                    : document?.clubs.length
                      ? "No measured option for this intent"
                      : document
                        ? "More shot evidence needed"
                        : "Finding your club"}
            </h2>
            <p>
              {error ??
                (document?.clubs.length
                  ? "Choose Normal to see your measured recommendation."
                  : document
                    ? "Add trusted full-swing carry and side readings to model this hole."
                    : "Using your latest trusted bag evidence.")}
            </p>
            {error && !issue ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setRetry((value) => value + 1);
                }}
              >
                Try again
              </button>
            ) : null}
            {issue === "plan" && (
              <Link href="/billing?required=pro&feature=course_twin_round_plan" prefetch={false}>
                Compare plans
              </Link>
            )}
            {issue === "bag" || (document && !document.clubs.length) ? (
              <Link href="/quick-bag" prefetch={false}>
                Open Quick Bag
              </Link>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
function PlanReason({ club }: { club: CourseTwinStrategyClub }) {
  const fairway = Math.round(club.probabilities.fairway * 100);
  const green = Math.round(club.probabilities.green * 100);
  return (
    <p className={styles.planReason}>
      {green > fairway
        ? `${green}% of simulated landings reach the mapped green.`
        : `${fairway}% of simulated landings reach the mapped fairway.`}{" "}
      {Math.round(modelledHazardChance(club) * 100)}% modelled hazard chance.
    </p>
  );
}

function PlanClubPicker({
  document,
  selected,
  onChange,
  label,
}: {
  document: CourseTwinStrategyDocument;
  selected: CourseTwinStrategyClub;
  onChange: (id: string) => void;
  label: string;
}) {
  return (
    <label className={styles.shotSelect}>
      <span className="sr-only">{label}</span>
      <span className={styles.selectWrap}>
        <select
          aria-label={label}
          value={selected.clubId}
          onChange={(event) => onChange(event.target.value)}
        >
          {document.clubs.map((club) => (
            <option key={club.clubId} value={club.clubId}>
              {formatClubType(club.clubType)} · {Math.round(club.carryMedianYd)} yd carry
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden />
      </span>
    </label>
  );
}
