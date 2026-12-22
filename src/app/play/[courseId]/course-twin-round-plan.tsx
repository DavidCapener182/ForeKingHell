"use client";
import { canUseFullRoundPlan } from "./round-plan-actions";
import Link from "next/link";
import {
  ArrowLeft,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CourseTwinManifest } from "@/lib/course-twin-contract";
import { mobilePlanHasMappedSurfaces, type MobilePlanIntent } from "@/lib/course-twin-mobile-plan";
import { roundPlanHoleCount, type RoundPlanHole } from "@/lib/course-twin-round-plan-model";
import { formatClubType } from "@/lib/club-format";
import styles from "./course-twin-overhead.module.css";
import { ProTrialCard } from "@/app/billing/pro-trial-card";
import { recordProductImpression } from "@/app/product-events";
import { CourseTwinMobilePlan } from "./course-twin-mobile-plan";

type SavedPlan = {
  intent: MobilePlanIntent;
  holesJson: RoundPlanHole[];
  createdAt: string;
  manifestPackageVersion: number;
};
export function CourseTwinRoundPlan({
  manifest,
  initialHoleNumber,
  pro,
  trialEligible,
  persistenceAvailable,
}: {
  manifest: CourseTwinManifest;
  initialHoleNumber?: number;
  pro: boolean;
  trialEligible: boolean;
  persistenceAvailable: boolean;
}) {
  const [canPlan, setCanPlan] = useState(pro);
  const page = useRef<HTMLElement>(null);
  const changedIntent = useRef(false);
  const savedRequest = useRef<AbortController | null>(null);
  const holeCount = roundPlanHoleCount(manifest);
  const [holeNumber, setHole] = useState(
    pro && initialHoleNumber && initialHoleNumber <= holeCount ? initialHoleNumber : 1,
  );
  const [intent, setIntent] = useState<MobilePlanIntent>("normal");
  const [saved, setSaved] = useState<SavedPlan | null>(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [paywall, setPaywall] = useState(false);
  const hole = manifest.holes.find((h) => h.holeNumber === holeNumber);
  const endpoint = `/api/course-twins/${encodeURIComponent(manifest.course.id)}/round-plan`;
  useEffect(() => {
    void recordProductImpression("course_twin_plan_opened", manifest.course.id).catch(() => {});
  }, [manifest.course.id]);
  useEffect(() => {
    void recordProductImpression(
      "course_twin_plan_hole_viewed",
      `${manifest.course.id}:${holeNumber}`,
    ).catch(() => {});
  }, [manifest.course.id, holeNumber]);
  useEffect(() => {
    if (!canPlan || !persistenceAvailable) return;
    const controller = new AbortController();
    savedRequest.current = controller;
    void fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        if (!controller.signal.aborted && data.plan) {
          setSaved(data.plan);
          if (!changedIntent.current) setIntent(data.plan.intent);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setMessage(e.message ?? "Saved plan unavailable.");
      });
    return () => controller.abort();
  }, [canPlan, endpoint, persistenceAvailable]);
  async function save() {
    savedRequest.current?.abort();
    setPending(true);
    setMessage("");
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setSaved(data.plan);
      setMessage("Round plan saved. Reopen this course before tee-off.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save. Try again.");
    } finally {
      setPending(false);
    }
  }
  async function next() {
    const entitled = canPlan || (await canUseFullRoundPlan().catch(() => false));
    if (entitled) setCanPlan(true);
    if (!entitled) {
      setPaywall(true);
      void recordProductImpression("course_twin_plan_upgrade_shown", manifest.course.id).catch(
        () => {},
      );
    } else goToHole(Math.min(holeCount, holeNumber + 1));
  }
  const savedHole = saved?.holesJson.find((item) => item.holeNumber === holeNumber);
  function describeSavedHole(item: RoundPlanHole) {
    if (item.status !== "ready" || item.clubType == null || item.carryMedianYd == null)
      return item.reason ?? "No measured option";
    const details = [
      formatClubType(item.clubType),
      Math.round(item.carryMedianYd) + " yd carry",
      item.intent,
    ];
    if (
      item.hazardChance != null &&
      !/estimated outline/i.test(item.disclosure) &&
      mobilePlanHasMappedSurfaces(manifest, item.holeNumber)
    ) {
      details.push("Modelled hazard chance ~" + Math.round(item.hazardChance * 100) + "%");
    }
    return details.join(" · ");
  }
  function exportPlan() {
    if (!saved) return;
    const lines = [
      `${manifest.course.name} — Round plan`,
      `Saved ${saved.createdAt} · Package ${saved.manifestPackageVersion} · Latest reliable bag`,
      ...saved.holesJson
        .filter((h) => h.holeNumber <= holeCount)
        .map((h) => `Hole ${h.holeNumber} · ${describeSavedHole(h)}. ${h.disclosure}`),
    ];
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "round-plan.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function goToHole(number: number) {
    setPaywall(false);
    setHole(number);
    const url = new URL(window.location.href);
    url.searchParams.set("hole", String(number));
    window.history.replaceState(null, "", url);
    page.current?.scrollTo({ top: 0 });
  }
  return (
    <main ref={page} id="main-content" className={styles.round} data-mobile-preserve-dark>
      <header className={styles.roundHeader}>
        <Link
          aria-label="Back to Course Twin"
          prefetch={false}
          href={`/play/${manifest.course.id}?hole=${holeNumber}&mode=strategy`}
        >
          <ArrowLeft aria-hidden />
        </Link>
        <div>
          <h1>Round plan</h1>
          <p>{manifest.course.name}</p>
        </div>
        {canPlan && (
          <button
            className={styles.save}
            onClick={save}
            disabled={pending || !persistenceAvailable}
          >
            <Bookmark aria-hidden />
            {pending ? "Saving…" : "Save plan"}
          </button>
        )}
      </header>
      <nav aria-label="Round plan holes" className={styles.navigation}>
        <button
          aria-label="Previous hole"
          disabled={holeNumber === 1}
          onClick={() => goToHole(holeNumber - 1)}
        >
          <ChevronLeft aria-hidden />
        </button>
        <div className={styles.holeHeading}>
          <span aria-live="polite">
            Hole {holeNumber} of {holeCount}
          </span>
          {hole && (
            <p>
              Par {hole.par} · {hole.yards} yd
            </p>
          )}
          {canPlan && (
            <>
              <ChevronDown aria-hidden />
              <select
                aria-label="Jump to hole"
                value={holeNumber}
                onChange={(e) => goToHole(Number(e.target.value))}
              >
                {Array.from({ length: holeCount }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    Hole {i + 1}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
        <button
          aria-label="Next hole"
          disabled={holeNumber === holeCount || paywall}
          onClick={next}
        >
          <ChevronRight aria-hidden />
        </button>
      </nav>
      {!paywall && (
        <div role="group" aria-label="Round plan intent" className={styles.modes}>
          {(["safe", "normal", "aggressive"] as const).map((value) => (
            <button
              key={value}
              disabled={pending}
              aria-pressed={intent === value}
              onClick={() => {
                changedIntent.current = true;
                setIntent(value);
                setMessage("");
              }}
            >
              {value[0].toUpperCase() + value.slice(1)}
            </button>
          ))}
        </div>
      )}
      {canPlan && !persistenceAvailable && (
        <p className={styles.notice} role="status">
          Saving round plans is temporarily unavailable. You can still use your measured plan.
        </p>
      )}
      {message && (
        <p className={styles.notice} role="status">
          {message}
        </p>
      )}
      {paywall ? (
        <section className={styles.paywall}>
          <h2>Hole 1 unlocked. Full {holeCount} is Pro.</h2>
          <p>Pro unlocks the rest of your round plan, AI coach and Data Chat.</p>
          {trialEligible ? <ProTrialCard /> : null}
          <Link href="/billing?required=pro&feature=course_twin_round_plan">Compare plans</Link>
          <button onClick={() => setPaywall(false)}>Back to Hole 1</button>
        </section>
      ) : hole ? (
        <CourseTwinMobilePlan
          key={holeNumber}
          manifest={manifest}
          hole={hole}
          allowCustomClub={false}
          selectedIntent={intent}
        />
      ) : (
        <p className={styles.notice} role="status">
          Hole geometry unavailable. No club recommendation can be modelled for this hole.
        </p>
      )}
      {saved && (
        <section className={styles.saved} aria-label="Saved hole plan">
          {savedHole && (
            <div>
              <h2>Saved plan · Hole {holeNumber}</h2>
              <p>{describeSavedHole(savedHole)}</p>
              <p>{savedHole.disclosure}</p>
            </div>
          )}
          <p>
            Saved {new Date(saved.createdAt).toLocaleDateString("en-GB")}. The map uses your latest
            bag data. Export keeps your saved snapshot.
            {saved.manifestPackageVersion !== manifest.packageVersion &&
              " Course mapping has changed since this save."}
          </p>
        </section>
      )}
      <div className={styles.links}>
        <Link href="/bag" prefetch={false}>
          Bag confidence
        </Link>
        {canPlan && (
          <button onClick={exportPlan} disabled={!saved}>
            <Download aria-hidden />
            Export saved plan
          </button>
        )}
      </div>
    </main>
  );
}
