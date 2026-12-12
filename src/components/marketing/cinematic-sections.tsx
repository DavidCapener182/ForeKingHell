import { ArrowUpRight, BadgeCheck, Database, Flag, ShieldCheck, Target } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { marketingJoinBetaHref } from "@/lib/marketing-links";

import cinematic from "./cinematic.module.css";
import { Reveal } from "./reveal";

const loop = [
  ["01", "Import", "Keep the original shot evidence."],
  ["02", "Trust", "Check which shots count towards your yardages."],
  ["03", "Practise", "Give the next range session one job."],
  ["04", "Play", "Take the number to the first tee."],
] as const;

const capabilities = [
  {
    number: "01",
    title: "Import",
    href: "/import",
    body: "Keep sessions from different launch monitors together.",
  },
  {
    number: "02",
    title: "Analyse",
    href: "/analyse",
    body: "Find gaps in your bag and see where you lose strokes.",
  },
  {
    number: "03",
    title: "Improve",
    href: "/practice",
    body: "Choose a drill based on your most common miss.",
  },
  {
    number: "04",
    title: "Plan",
    href: "/play",
    body: "Plan a tee shot in Course Twin and record the round.",
  },
] as const;

const productScreens = [
  {
    number: "01",
    eyebrow: "Today",
    title: "What changed today?",
    body: "Compare your latest session with earlier practice. Open the shots behind each change.",
    image: "/assets/landing/product-today.avif",
    alt: "LM World Tour Today screen showing a measured session review and decision confidence",
    focusLabel: "Session comparison",
    focusTitle: "Better than your previous baseline",
  },
  {
    number: "02",
    eyebrow: "Bag",
    title: "Know your carry for each club.",
    body: "Check the gap between clubs, how often you hit each distance and which clubs need another test.",
    image: "/assets/landing/product-bag.avif",
    alt: "LM World Tour Bag screen showing trusted club numbers, bag health and the distance ladder",
    focusLabel: "Bag confidence",
    focusTitle: "9 of 10 clubs have trusted numbers",
  },
  {
    number: "03",
    eyebrow: "Practice Planner",
    title: "Give the next session one clear job.",
    body: "Choose how long you have at the range. Get drills for your goal and check the results after your next upload.",
    image: "/assets/landing/product-practice.avif",
    alt: "LM World Tour Practice Planner screen showing a structured training programme and its evidence context",
    focusLabel: "Practice plan",
    focusTitle: "One clear job. Scored after upload.",
  },
] as const;

const practiceBlocks = [
  ["01", "Warm up", "8 shots", "Find the strike before the test starts."],
  ["02", "Start line", "10 shots", "Hold one window and score every attempt."],
  ["03", "Driver test", "15 measured shots", "Count how many drives finish inside your target."],
  ["04", "Review", "Against baseline", "Compare the result with your last session."],
] as const;
const practicePhases = ["intro", "line", "zone", "resolve"] as const;

export function BrandPromise() {
  return (
    <section
      id="how-it-works"
      className={cinematic.promise}
      aria-labelledby="promise-title"
      data-scroll-pause="promise"
    >
      <div className={cinematic.promiseStage}>
        <div className={cinematic.promiseImage} aria-hidden>
          <Image
            src="/assets/landing/promise-walk.avif"
            alt=""
            fill
            sizes="100vw"
            data-scene-parallax
          />
          <span />
        </div>
        <Reveal className={cinematic.promiseLead} from="left">
          <p className={cinematic.kicker}>Range to first tee</p>
          <h2 id="promise-title">
            Your numbers should do more than <span>sit in a dashboard.</span>
          </h2>
        </Reveal>
        <div className={cinematic.loopRail}>
          <div
            className={cinematic.evidenceAxis}
            aria-hidden
            data-scene-vars="intro line zone resolve"
          >
            <span />
            <span />
          </div>
          <div className={cinematic.evidenceCore} data-scene-vars="intro line zone resolve">
            <Database aria-hidden />
            <small>One traceable record</small>
            <strong>Same evidence</strong>
          </div>
          {loop.map(([number, title, detail], index) => (
            <Reveal
              as="article"
              className={cinematic.loopStep}
              from={index % 2 ? "right" : "left"}
              key={number}
              sceneVars={practicePhases[index]}
            >
              <span>{number}</span>
              <div>
                <h3>{title}</h3>
                <p>{detail}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal as="p" className={cinematic.promiseCoda} from="scale">
          Same evidence. Four better decisions.
        </Reveal>
      </div>
    </section>
  );
}

export function PracticeShowcase() {
  return (
    <section
      id="practice"
      className={cinematic.practice}
      aria-labelledby="practice-title"
      data-scroll-pause="practice"
    >
      <div className={cinematic.practiceStage}>
        <div className={cinematic.practiceMedia}>
          <Image
            src="/assets/landing/practice-job.avif"
            alt="Golfer setting up a measured range practice station with alignment rods and a launch monitor"
            fill
            sizes="(max-width: 767px) 100vw, 66vw"
            data-scene-progress
          />
          <span className={cinematic.practiceShade} aria-hidden />
          <div className={cinematic.rangeCaption}>
            <Target aria-hidden />
            <span>Alignment · target · evidence</span>
          </div>
        </div>
        <Reveal className={cinematic.practiceCopy} from="right">
          <p className={cinematic.kicker}>Practice planner</p>
          <h2 id="practice-title">Make your next bucket count.</h2>
          <p>
            If your drives keep drifting right, set a target corridor. Hit 15 drives and see how
            many finish inside it.
          </p>
          <article className={cinematic.practicePrescription} aria-label="Today's practice plan">
            <header>
              <span>Today&apos;s practice · Driver</span>
              <BadgeCheck aria-hidden />
            </header>
            <strong>How often can you find the fairway?</strong>
            <ul className={cinematic.practiceWorkflow} data-scene-progress>
              {practiceBlocks.map(([number, title, measure, detail], index) => (
                <li
                  key={number}
                  data-practice-step={number}
                  data-scene-vars={practicePhases[index]}
                >
                  <span>{number}</span>
                  <div>
                    <p>
                      <b>{title}</b>
                      <em>{measure}</em>
                    </p>
                    <small>{detail}</small>
                  </div>
                </li>
              ))}
            </ul>
          </article>
          <a className={cinematic.textLink} href="#product-screens">
            See it in the current product <ArrowUpRight aria-hidden />
          </a>
        </Reveal>
      </div>
    </section>
  );
}

export function ProductScreensShowcase() {
  return (
    <section
      id="product-screens"
      className={cinematic.productScreens}
      aria-labelledby="product-screens-title"
    >
      <div className={cinematic.productScreensIntro} data-scroll-pause="product-intro">
        <div className={cinematic.productScreensIntroStage}>
          <div className={cinematic.productScreensIntroImage} aria-hidden>
            <Image
              src="/assets/landing/product-review.avif"
              alt=""
              fill
              sizes="100vw"
              data-scene-parallax
            />
            <span />
          </div>
          <Reveal className={cinematic.productScreensHeading} from="left">
            <p className={cinematic.kicker}>Inside your golf workspace</p>
            <h2 id="product-screens-title">From the range to the tee.</h2>
            <p className={cinematic.sectionDescription}>
              Explore a sample session, the club distances it informs and the plan for your next
              visit.
            </p>
          </Reveal>
        </div>
      </div>
      <div className={cinematic.productScreenList}>
        {productScreens.map((screen, index) => (
          <article
            className={cinematic.productScreenCard}
            id={`preview-${screen.eyebrow.toLowerCase().replaceAll(" ", "-")}`}
            key={screen.eyebrow}
            data-immersive={index === 0 ? "true" : "false"}
            data-scroll-pause={index === 0 ? `product-${screen.number}` : undefined}
          >
            <div className={cinematic.productScreenStage}>
              <div className={cinematic.productScreenBackdrop} aria-hidden>
                <Image src={screen.image} alt="" fill sizes="100vw" data-scene-parallax />
                <span />
              </div>
              <Reveal
                className={cinematic.productScreenCopy}
                from={index % 2 ? "right" : "left"}
                sceneVars="ui"
              >
                <span>{screen.number}</span>
                <p>{screen.eyebrow}</p>
                <h3>{screen.title}</h3>
                <p>{screen.body}</p>
                <a
                  href={screen.image}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cinematic.textLink}
                >
                  Open full {screen.eyebrow} preview (new tab)
                </a>
                <p className={cinematic.previewNote}>
                  Product preview; displayed figures are illustrative.
                </p>
              </Reveal>
              <Reveal className={cinematic.productScreenshot} from="scale">
                <Image
                  src={screen.image}
                  alt={screen.alt}
                  width={1440}
                  height={900}
                  sizes="80vw"
                  data-scene-vars="zone"
                />
                <div
                  className={cinematic.productFocusCard}
                  aria-hidden
                  data-scene-vars="resolve ui"
                >
                  <span>{screen.focusLabel}</span>
                  <strong>{screen.focusTitle}</strong>
                  <i data-scene-vars="ui" />
                </div>
              </Reveal>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function EditorialFeatureGrid() {
  return (
    <section id="features" className={cinematic.editorial} aria-labelledby="features-title">
      <div className={cinematic.editorialIntroPause} data-scroll-pause="workspace">
        <div className={cinematic.editorialIntroStage}>
          <div className={cinematic.editorialIntroImage} aria-hidden>
            <Image
              src="/assets/landing/connected-bag.avif"
              alt=""
              fill
              sizes="100vw"
              data-scene-parallax
            />
            <span />
          </div>
          <Reveal className={cinematic.editorialHeading} from="left">
            <p className={cinematic.kicker}>Across your game</p>
            <h2 id="features-title">One shot history. Four ways to use it.</h2>
          </Reveal>
          <Reveal as="article" className={cinematic.capabilityManifest} from="up">
            <p className={cinematic.kicker}>Your golf tools</p>
            <div>
              {capabilities.map(({ number, title, body, href }) => (
                <section key={title}>
                  <span className={cinematic.capabilityNumber} aria-hidden>
                    {number}
                  </span>
                  <h3>{title}</h3>
                  <p>{body}</p>
                  <Link
                    href={`/login?next=${encodeURIComponent(href)}`}
                    className={cinematic.textLink}
                  >
                    Explore {title.toLowerCase()}
                  </Link>
                </section>
              ))}
            </div>
          </Reveal>
        </div>
      </div>

      <div className={cinematic.editorialSupportPause} data-scroll-pause="support">
        <div className={cinematic.editorialGrid}>
          <div className={cinematic.editorialSupportImage} aria-hidden>
            <Image
              src="/assets/landing/connected-bag.avif"
              alt=""
              fill
              sizes="100vw"
              data-scene-parallax
            />
            <span />
          </div>
          <Reveal as="article" className={cinematic.communityFeature} from="left">
            <div>
              <Flag aria-hidden />
              <span id="community">Community, after the golf</span>
            </div>
            <h3>Compete on evidence, not noise.</h3>
            <p>
              Challenges, groups, records, achievements and tournaments stay connected to actual
              golf activity.
            </p>
            <Link href={marketingJoinBetaHref}>Join the beta</Link>
          </Reveal>

          <Reveal as="article" className={cinematic.evidenceFeature} from="right">
            <ShieldCheck aria-hidden />
            <p>Measured</p>
            <p>Reconstructed</p>
            <p>Modelled</p>
            <strong>Never quietly conflated.</strong>
          </Reveal>

          <Reveal as="article" className={cinematic.dataFeature} from="scale">
            <Database aria-hidden />
            <span>Data Chat</span>
            <strong>Explain the record. Never alter it.</strong>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
