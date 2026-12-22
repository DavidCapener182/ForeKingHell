"use client";

import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUpRight, RotateCcw } from "lucide-react";

import { FlightTrace } from "@/components/visuals/flight-trace";
import { trackPlausibleEvent } from "@/lib/analytics";
import { marketingDemoClubs, type MarketingDemoClub } from "@/lib/marketing-demo-data";
import { marketingJoinBetaHref } from "@/lib/marketing-links";

import cinematic from "./cinematic.module.css";

const { props: mobileCourse } = getImageProps({
  src: "/assets/landing/hero-course-mobile.avif",
  alt: "",
  width: 941,
  height: 1672,
  sizes: "100vw",
});

// Perspective sketches for the fictional bag. The player's own charts use measured coordinates.
const flights = {
  driver: { x: 30, y: 138, curve: "C 241 -23 77 -15" },
  "seven-iron": { x: 82, y: 170, curve: "C 245 -61 120 -22" },
  wedge: { x: 132, y: 205, curve: "C 246 -81 154 -38" },
} satisfies Record<MarketingDemoClub["key"], { x: number; y: number; curve: string }>;

export function HeroProductStage() {
  const [club, setClub] = useState<MarketingDemoClub>(marketingDemoClubs[0]);
  const [replay, setReplay] = useState(0);
  const { x, y, curve } = flights[club.key];

  return (
    <section className={cinematic.hero} aria-labelledby="hero-title">
      <picture className={cinematic.heroCourse}>
        <source
          media="(max-width: 767px)"
          srcSet={mobileCourse.srcSet ?? mobileCourse.src}
          sizes={mobileCourse.sizes}
        />
        <img
          src="/assets/landing/hero-course-desktop.avif"
          alt=""
          width="1828"
          height="860"
          fetchPriority="high"
          decoding="async"
          data-hero-layer
        />
      </picture>

      <div className={cinematic.heroIntro}>
        <p className={cinematic.heroKicker}>Launch monitor analytics</p>
        <h1 tabIndex={-1} id="hero-title" className={cinematic.heroTitle}>
          <span>
            <b>Stop guessing.</b>
          </span>
          <span>
            <b>Start knowing.</b>
          </span>
        </h1>
        <div className={cinematic.heroCopy}>
          <p>
            Import your launch-monitor shots to see how far each club carries, where you miss and
            what to practise next.
          </p>
          <div className={cinematic.heroActions} data-mobile-cta-origin>
            <Link
              href={marketingJoinBetaHref}
              className={cinematic.primaryAction}
              onClick={() => trackPlausibleEvent("Public Join Beta Clicked")}
            >
              Join the beta <ArrowUpRight aria-hidden size={18} />
            </Link>
            <a className={cinematic.secondaryAction} href="#how-it-works">
              See the system <ArrowDown aria-hidden size={16} />
            </a>
          </div>
        </div>
      </div>

      <div className={cinematic.heroScene}>
        <div className={cinematic.heroPlayer} aria-hidden="true">
          <Image
            src="/assets/landing/hero-golfer.webp"
            alt=""
            width={1122}
            height={1402}
            loading="eager"
            fetchPriority="high"
            sizes="(max-width: 767px) 70vw, 48vw"
          />
        </div>
        <div className={cinematic.heroFlight} aria-hidden="true" key={club.key + replay}>
          <svg viewBox="0 0 280 310" preserveAspectRatio="none">
            <g className={cinematic.heroLanding}>
              <ellipse cx={x} cy={y} rx={28} ry={7} fill="currentColor" opacity=".28" />
              <ellipse
                cx={x}
                cy={y}
                rx={28}
                ry={7}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </g>
            <FlightTrace path={`M 265 301 ${curve} ${x} ${y}`} />
          </svg>
          <span
            className={cinematic.heroDistance}
            style={{ left: `${(x / 280) * 100}%`, top: `${(y / 310) * 100}%` }}
          >
            {club.carry} <small>yd</small>
          </span>
        </div>
      </div>
      <div className={cinematic.bagStrip} id="sample-bag" role="group" aria-label="Sample bag">
        <div className={cinematic.bagSelection}>
          <span className={cinematic.bagCaption}>Sample bag</span>
          <div className={cinematic.bagClubs}>
            {marketingDemoClubs.map((item) => (
              <button
                type="button"
                key={item.key}
                aria-pressed={item.key === club.key}
                onClick={() => setClub(item)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div aria-live="polite" aria-atomic="true" className={cinematic.bagReadout}>
          <span className="sr-only">{club.label} example</span>
          <dl key={club.key}>
            <div>
              <dt>Median carry</dt>
              <dd>
                {club.carry} <small>yd</small>
              </dd>
            </div>
            <div>
              <dt>Carry range</dt>
              <dd>{club.range}</dd>
            </div>
            <div>
              <dt>Shots</dt>
              <dd>{club.sample}</dd>
            </div>
            <div>
              <dt>Confidence</dt>
              <dd>{club.confidence}</dd>
            </div>
          </dl>
        </div>
        <button
          className={cinematic.bagReplay}
          type="button"
          aria-label="Replay sample flight"
          onClick={() => setReplay((value) => value + 1)}
        >
          <RotateCcw size={17} aria-hidden /> <span>Replay</span>
        </button>
      </div>
    </section>
  );
}
