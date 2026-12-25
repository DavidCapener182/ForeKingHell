"use client";

import Image from "next/image";
import { ChevronsLeftRight } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { SHOT_PLANS } from "./course-twin-data";
import type { MarketingCourseTwinClub } from "./course-twin-types";
import styles from "./course-twin-reveal.module.css";

// Artwork coordinates for the illustrative 350 yd par four. These are examples, never player data.
const examples = {
  driver: {
    carry: 238,
    x: 328,
    rx: 129,
    ry: 82,
    angle: 11,
    landings: [
      [287, 378],
      [318, 352],
      [263, 332],
      [273, 425],
      [342, 393],
      [363, 359],
      [303, 443],
      [408, 427],
      [433, 393],
      [353, 439],
    ],
    risk: "Two example landings reach the right bunker. The longer carry leaves a shorter approach.",
  },
  "three-wood": {
    carry: 218,
    x: 306,
    rx: 88,
    ry: 73,
    angle: -4,
    landings: [
      [262, 417],
      [291, 392],
      [307, 422],
      [333, 401],
      [348, 437],
      [280, 453],
      [319, 460],
      [248, 453],
      [304, 486],
      [366, 467],
    ],
    risk: "The 3 Wood group avoids the sand and leaves 20 yd more to the flag.",
  },
} as const;
const x = (value: number) => `${(100 * value) / 644}%`;
const y = (value: number) => `${(100 * value) / 1024}%`;

function route(fromX: number, fromY: number, toX: number, toY: number): CSSProperties {
  return {
    left: x(fromX),
    top: y(fromY),
    height: y(Math.hypot(toX - fromX, toY - fromY)),
    transform: `rotate(${Math.atan2(fromX - toX, toY - fromY)}rad)`,
  };
}

export default function CourseTwinReveal() {
  const [club, setClub] = useState<MarketingCourseTwinClub>("driver");
  const [amount, setAmount] = useState(65);
  function revealAt(event: React.PointerEvent<HTMLInputElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (width > 0)
      setAmount(Math.max(0, Math.min(100, Math.round((100 * (event.clientX - left)) / width))));
  }
  const plan = examples[club];
  const landingY = 928 - (plan.carry * (928 - 142)) / 350;
  const mode = amount === 0 ? "Hole only" : amount === 100 ? "Full plan" : "Split";
  return (
    <section
      className={styles.reveal}
      data-course-twin-fallback
      data-fallback-mode="data-saving"
      data-course-reveal
      aria-label="Compare modelled tee shots"
    >
      <div className={styles.controls} role="group" aria-label="Example club">
        {(["driver", "three-wood"] as const).map((id) => (
          <button key={id} type="button" aria-pressed={club === id} onClick={() => setClub(id)}>
            {SHOT_PLANS[id].label}
          </button>
        ))}
      </div>
      <div
        className={styles.map}
        data-vaul-no-drag
        style={{ "--cut": `${amount}%` } as CSSProperties}
      >
        <div className={styles.art}>
          <Image
            src="/assets/hole-350-aerial.jpg"
            alt="Illustrative par four with a right fairway bunker and two greenside bunkers"
            width={644}
            height={1024}
            sizes="(max-width: 500px) 62vw, 320px"
            draggable={false}
          />
        </div>
        <div className={styles.mask} aria-hidden data-plan-overlay>
          <div className={styles.art}>
            <span className={styles.route} style={route(322, 142, plan.x, landingY)} />
            <span className={styles.route} data-tee style={route(plan.x, landingY, 310, 928)} />
            <span
              className={styles.zone}
              style={{
                left: x(plan.x),
                top: y(landingY),
                width: x(plan.rx * 2),
                height: y(plan.ry * 2),
                transform: `translate(-50%,-50%) rotate(${plan.angle}deg)`,
              }}
            />
            <span className={styles.ball} style={{ left: x(310), top: y(928) }} data-tee />
            <span className={styles.flag} style={{ left: x(322), top: y(142) }} />
            {plan.landings.map(([cx, cy]) => (
              <span
                key={cx}
                className={styles.ball}
                style={{ left: x(cx), top: y(cy) }}
                data-sand={club === "driver" && cx >= 400}
              />
            ))}
          </div>
        </div>
        {amount >= 65 && (
          <div className={styles.art} aria-hidden>
            <span className={styles.marker} style={{ top: "23%" }}>
              {350 - plan.carry} yd left
            </span>
            <span className={styles.marker} style={{ top: "71%" }}>
              {plan.carry} yd carry
            </span>
          </div>
        )}
        {mode === "Split" && (
          <span className={styles.divider} aria-hidden>
            <span>
              <ChevronsLeftRight size={18} />
            </span>
          </span>
        )}
        <input
          type="range"
          min={0}
          max={100}
          value={amount}
          aria-label="Reveal the shot plan"
          data-vaul-no-drag
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            revealAt(event);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) revealAt(event);
          }}
          aria-valuetext={mode === "Split" ? `${amount}% of the plan revealed` : mode}
          onChange={(event) => setAmount(event.currentTarget.valueAsNumber)}
        />
      </div>
      <div className={styles.controls} role="group" aria-label="Plan visibility">
        {(["Hole only", "Split", "Full plan"] as const).map((label, index) => (
          <button
            key={label}
            type="button"
            aria-pressed={mode === label}
            onClick={() => setAmount(index * 50)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={styles.readout}>
        <span className="text-xs font-semibold tracking-wide text-muted-foreground">
          PAR 4 · 350 YD · MODELLED
        </span>
        <div role="status" className="grid gap-2">
          <h3 className="text-lg font-semibold">
            {SHOT_PLANS[club].label} · {plan.carry} yd carry · {350 - plan.carry} yd left
          </h3>
          <p>{plan.risk}</p>
          <dl className="flex flex-wrap justify-between gap-x-3 border-y py-3">
            <dt>Expected carry (modelled)</dt>
            <dd className="font-semibold">{SHOT_PLANS[club].expectedCarry}</dd>
          </dl>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          Drag across the hole or choose a view. The landing pattern is illustrative and uses no
          live course or player data.
        </p>
        <p className="text-xs text-muted-foreground">Data-saving course preview</p>
      </div>
    </section>
  );
}
