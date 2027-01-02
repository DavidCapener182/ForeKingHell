"use client";

import { useClientReady } from "@/hooks/use-client-ready";
import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronDown, Cuboid, Flag, Map, Mountain, Route } from "lucide-react";
import type { CourseRouting } from "@/lib/course-visit";
import { CourseRoutingMap } from "@/app/courses/course-routing-map";
import { courseScenePreview } from "./scene-preview";
import styles from "./course-twin-catalogue.module.css";

import { AppEmptyState } from "@/components/app/app-empty-state";
import { DataToolbar } from "@/components/app/data-toolbar";
import { EntityCombobox } from "@/components/app/entity-combobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

type CourseTwinCatalogueItem = {
  courseId: string;
  name: string;
  country: string | null;
  grade: string;
  mappedHoles: number | null;
  terrainResolutionM: number | null;
  warning: string | null;
  previewImageUrl?: string | null;
  routing?: CourseRouting | null;
  revisit?: { number: number; over: number; par: number; context: string } | null;
};

const decimalFormatter = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

export function CourseTwinCatalogue({ twins }: { twins: CourseTwinCatalogueItem[] }) {
  const [query, setQuery] = useState("");
  const [holeCount, setHoleCount] = useState("all");
  const layouts = useMemo(
    () =>
      Array.from(
        new Set(twins.flatMap((t) => (t.mappedHoles == null ? [] : [t.mappedHoles]))),
      ).sort((a, b) => a - b),
    [twins],
  );
  const [grade, setGrade] = useState("all");
  const visibleTwins = useMemo(() => {
    const cleanQuery = query
      .trim()
      .toLowerCase()
      .replace(/^(9|18)-?\s*holes?$/, "$1 holes");

    return twins.filter((twin) => {
      const matchesQuery =
        !cleanQuery ||
        `${twin.name} ${twin.country ?? ""} ${twin.grade} ${twin.mappedHoles ?? ""} holes`
          .toLowerCase()
          .includes(cleanQuery);
      const matchesLayout = holeCount === "all" || String(twin.mappedHoles) === holeCount;
      const matchesGrade = grade === "all" || twin.grade === grade;
      return matchesQuery && matchesLayout && matchesGrade;
    });
  }, [holeCount, grade, query, twins]);

  if (!twins.length)
    return (
      <AppEmptyState
        title="No Course Twin available"
        description="No generated course package is available for this account yet. Your course records and mapped holes remain available."
        primaryAction={
          <Button asChild variant="outline">
            <Link href="/courses">Review mapped courses</Link>
          </Button>
        }
      />
    );

  return (
    <div className={styles.catalogue} data-course-twin-filtered-catalogue>
      <DataToolbar
        className={styles.toolbar}
        query={query}
        onQueryChange={setQuery}
        searchLabel="Search Course Twins"
        resultLabel={
          <span role="status">
            {visibleTwins.length} of {twins.length} courses
          </span>
        }
        filters={
          <>
            {layouts.length > 1 && (
              <EntityCombobox
                value={holeCount}
                onValueChange={setHoleCount}
                label="Filter by mapped holes"
                placeholder="All holes"
                searchPlaceholder="Find a layout…"
                className={styles.layoutFilter}
                options={[
                  { value: "all", label: "All holes" },
                  ...layouts.map((count) => ({ value: String(count), label: count + " holes" })),
                ]}
              />
            )}
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={grade}
              onValueChange={(value) => value && setGrade(value)}
              aria-label="Course Twin grade"
              className={styles.grades}
            >
              <ToggleGroupItem value="all" className="min-h-11">
                All grades
              </ToggleGroupItem>
              {Array.from(new Set(twins.map((twin) => twin.grade)))
                .sort()
                .map((value) => (
                  <ToggleGroupItem key={value} value={value} className="min-h-11">
                    Grade {value}
                  </ToggleGroupItem>
                ))}
            </ToggleGroup>
          </>
        }
      />

      {visibleTwins.length ? (
        <div className={styles.courses}>
          {visibleTwins.map((twin, index) => (
            <TwinCard twin={twin} key={twin.courseId} priority={index === 0} />
          ))}
        </div>
      ) : (
        <AppEmptyState
          title="No Course Twins match"
          description="Clear the filters to return to every available generated course package."
          primaryAction={
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setQuery("");
                setHoleCount("all");
                setGrade("all");
              }}
            >
              Clear filters
            </Button>
          }
        />
      )}
    </div>
  );
}

function TwinCard({ twin, priority }: { twin: CourseTwinCatalogueItem; priority: boolean }) {
  const ready = useClientReady();
  const [view, setView] = useState<"scene" | "course" | "hole">("scene");
  const layout = view !== "scene";
  const revisit = twin.revisit;
  const hole = view === "hole" && twin.routing?.focus ? revisit?.number : undefined;
  const mapHref = `/play/${twin.courseId}?quality=2d` + (hole ? "&hole=" + hole : "");
  return (
    <Card data-course-twin={twin.courseId} className={styles.course}>
      <div className={styles.media}>
        {layout && twin.routing ? (
          <div className={styles.layout} data-twin-layout>
            <CourseRoutingMap
              className={styles.diagram}
              name={twin.name}
              map={twin.routing}
              hole={hole}
            />
            <div className={styles.layoutInfo}>
              <strong>
                {hole && revisit ? "Hole " + revisit.number : twin.routing.holes + " holes"}
              </strong>
              {hole && revisit && <span>Par {revisit.par}</span>}
              <Link href={mapHref} prefetch={false}>
                Open 2D map ↗
              </Link>
            </div>
          </div>
        ) : (
          <TwinPreview key={twin.previewImageUrl} twin={twin} priority={priority} />
        )}
        {twin.routing ? (
          <button
            type="button"
            className={styles.mapLink}
            disabled={!ready}
            onClick={() => setView(layout ? "scene" : "course")}
          >
            {layout ? <Cuboid aria-hidden /> : <Map aria-hidden />}
            {layout ? "Course view" : "Layout"}
          </button>
        ) : (
          <Link href={mapHref} prefetch={false} className={styles.mapLink}>
            <Map aria-hidden />
            2D map
          </Link>
        )}
        <span className={styles.credit}>© OpenStreetMap contributors</span>
      </div>
      <div className={styles.copy}>
        <div className={styles.location}>
          <span>{twin.country || "Mapped course"}</span>
          <Badge variant={twin.grade === "A" ? "default" : "secondary"}>Grade {twin.grade}</Badge>
        </div>
        <h2>{twin.name}</h2>
        {revisit && (
          <div className={styles.revisit}>
            <span>
              Last {revisit.context === "Course" ? "round" : "sim round"} · +{revisit.over} on hole{" "}
              {revisit.number}
            </span>
            {twin.routing?.focus ? (
              <button
                disabled={!ready}
                type="button"
                onClick={() => setView(hole ? "course" : "hole")}
              >
                {hole ? "See all holes" : "Revisit hole " + revisit.number}
              </button>
            ) : (
              <Link
                href={`/play/${twin.courseId}?quality=2d&hole=${revisit.number}`}
                prefetch={false}
              >
                Revisit hole {revisit.number}
              </Link>
            )}
          </div>
        )}
        {twin.warning && <p className={styles.warning}>{twin.warning}</p>}
      </div>
      <div className={styles.actions}>
        <Button asChild>
          <Link
            href={hole ? `/play/${twin.courseId}?hole=${hole}` : `/play/${twin.courseId}`}
            prefetch={false}
            className={styles.open}
          >
            <Cuboid aria-hidden /> {hole ? "Open hole " + hole : "Open Course Twin"}
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link
            href={`/play/${twin.courseId}?mode=plan`}
            aria-label={`Round plan for ${twin.name}`}
            prefetch={false}
          >
            <Route aria-hidden />
            Round plan
          </Link>
        </Button>
      </div>
      <details className={styles.facts}>
        <summary>
          <span>
            <Flag aria-hidden />
            {twin.mappedHoles === null ? <span>Not recorded</span> : `${twin.mappedHoles} holes`}
          </span>
          <span>
            <Mountain aria-hidden />
            {twin.terrainResolutionM == null ? (
              <span>Not recorded</span>
            ) : (
              `${decimalFormatter.format(twin.terrainResolutionM)} m terrain`
            )}
          </span>
          <span className="sr-only">Course details and 2D fallback</span>
          <ChevronDown aria-hidden />
        </summary>
        <p>
          Compare clubs using measured shots from your bag. Plan hole 1 for free or the full round
          with Pro.
        </p>
        {courseScenePreview(twin.courseId) && (
          <p>
            3D course preview · Hole {courseScenePreview(twin.courseId)?.hole}. Scenery is
            illustrative. Check hazards and green conditions before playing.
          </p>
        )}
        <Link href={`/courses/${twin.courseId}/holes`} prefetch={false}>
          View mapped holes
        </Link>
      </details>
    </Card>
  );
}

function TwinPreview({ twin, priority }: { twin: CourseTwinCatalogueItem; priority: boolean }) {
  const preview = courseScenePreview(twin.courseId);
  const [useAerial, setUseAerial] = useState(!preview);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const src = useAerial || !preview ? twin.previewImageUrl : preview.src;
  if (!src || failed)
    return (
      <div className={styles.noImage}>
        <Mountain aria-hidden />
        <p>{failed ? "Preview could not load" : "No preview image available"}</p>
      </div>
    );
  return (
    <>
      {!loaded && (
        <span className={styles.noImage} role="status">
          Loading course preview…
        </span>
      )}
      <Image
        key={src}
        src={src}
        fill
        alt={
          useAerial || !preview
            ? `${twin.name} mapped terrain preview`
            : `${twin.name}, hole ${preview.hole} in Course Twin`
        }
        unoptimized={!useAerial || !src.startsWith("/course-twins/")}
        sizes="(max-width: 680px) 100vw, (max-width: 1200px) 50vw, 33vw"
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        className="object-contain"
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (!useAerial && twin.previewImageUrl) setUseAerial(true);
          else setFailed(true);
        }}
      />
      {loaded && (
        <span className={styles.hole}>
          {useAerial || !preview ? "Aerial view" : `Hole ${preview.hole}`}
        </span>
      )}
    </>
  );
}
