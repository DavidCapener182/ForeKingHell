"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Cuboid, Flag, Mountain, ArrowUpRight, MapPin, Info } from "lucide-react";

import { AppEmptyState } from "@/components/app/app-empty-state";
import { DataToolbar } from "@/components/app/data-toolbar";
import { EntityCombobox } from "@/components/app/entity-combobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardTitle } from "@/components/ui/card";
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
};

const decimalFormatter = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

export function CourseTwinCatalogue({ twins }: { twins: CourseTwinCatalogueItem[] }) {
  const [query, setQuery] = useState("");
  const [courseId, setCourseId] = useState("all");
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
      const matchesCourse = courseId === "all" || twin.courseId === courseId;
      const matchesGrade = grade === "all" || twin.grade === grade;
      return matchesQuery && matchesCourse && matchesGrade;
    });
  }, [courseId, grade, query, twins]);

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
    <div
      className="grid gap-3 [&_[data-data-toolbar]_button]:min-h-11 [&_[data-data-toolbar]_button]:min-w-11 [&_[data-data-toolbar]_input]:min-h-11"
      data-course-twin-filtered-catalogue
    >
      <DataToolbar
        className="[&_[data-slot=input-group]]:h-11 [&_[data-slot=input-group]]:overflow-visible"
        query={query}
        onQueryChange={setQuery}
        searchLabel="Search Course Twins"
        resultLabel={`${visibleTwins.length} of ${twins.length} courses`}
        filters={
          <>
            <EntityCombobox
              value={courseId}
              onValueChange={setCourseId}
              label="Course"
              placeholder="All courses"
              searchPlaceholder="Find a course…"
              className="w-full sm:w-56"
              options={[
                { value: "all", label: "All courses" },
                ...twins.map((twin) => ({
                  value: twin.courseId,
                  label: twin.name,
                  description: twin.country ?? `Grade ${twin.grade}`,
                })),
              ]}
            />
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={grade}
              onValueChange={(value) => value && setGrade(value)}
              aria-label="Course Twin grade"
              className="flex-wrap"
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
        activeFilters={[
          ...(courseId !== "all"
            ? [
                {
                  id: "course",
                  label: twins.find((twin) => twin.courseId === courseId)?.name ?? "Course",
                  onRemove: () => setCourseId("all"),
                },
              ]
            : []),
          ...(grade !== "all"
            ? [{ id: "grade", label: `Grade ${grade}`, onRemove: () => setGrade("all") }]
            : []),
        ]}
        onClearFilters={() => {
          setQuery("");
          setCourseId("all");
          setGrade("all");
        }}
      />

      {visibleTwins.length ? (
        <>
          <p className="text-sm text-muted-foreground">
            Open a course to fly over each hole. Planning a round with club suggestions from your
            bag requires Pro.
          </p>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibleTwins.map((twin) => (
              <Card
                key={twin.courseId}
                data-course-twin={twin.courseId}
                className="group flex min-w-0 flex-col gap-4 overflow-hidden pt-0 motion-safe:transition-shadow hover:shadow-lg"
              >
                <div className="relative">
                  <TwinPreview key={twin.previewImageUrl} twin={twin} />
                  <Badge className="absolute right-3 top-3 border-white/20 bg-[#082c24]/90 text-white">
                    Grade {twin.grade}
                  </Badge>
                </div>
                <CardContent className="grid gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <MapPin size={14} aria-hidden />
                    {twin.country ?? "Mapped course"}
                  </div>
                  <CardTitle className="break-words text-xl leading-tight">{twin.name}</CardTitle>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm">
                    <span className="inline-flex items-center gap-2">
                      <Flag className="size-4" aria-hidden />
                      {twin.mappedHoles ? twin.mappedHoles + " holes" : "Hole count unavailable"}
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <Mountain className="size-4" aria-hidden />
                      {twin.terrainResolutionM === null
                        ? "Resolution unavailable"
                        : decimalFormatter.format(twin.terrainResolutionM) + " m terrain grid"}
                    </span>
                  </div>
                  {twin.warning && (
                    <p className="flex gap-2 rounded-lg bg-muted p-3 text-sm leading-5">
                      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                      {twin.warning}
                    </p>
                  )}
                </CardContent>
                <CardFooter className="mt-auto flex-wrap gap-2">
                  <Button asChild className="min-h-11 w-full">
                    <Link href={`/play/${twin.courseId}`} prefetch={false}>
                      <Cuboid className="size-4" aria-hidden /> Open Course Twin
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="min-h-11 w-full">
                    <Link href={`/play/${twin.courseId}?mode=plan`} prefetch={false}>
                      Plan this round · Pro <ArrowUpRight className="size-4" aria-hidden />
                    </Link>
                  </Button>

                  <details className="w-full text-sm">
                    <summary className="min-h-11 cursor-pointer content-center font-medium">
                      Course details and 2D fallback
                    </summary>
                    <p className="mb-2 text-muted-foreground">
                      If 3D cannot run on this device, inspect the same course’s mapped holes and
                      coordinates.
                    </p>
                    <Button asChild variant="outline" className="min-h-11">
                      <Link href={`/courses/${twin.courseId}/holes`} prefetch={false}>
                        View mapped holes
                      </Link>
                    </Button>
                  </details>
                </CardFooter>
              </Card>
            ))}
          </div>
        </>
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
                setCourseId("all");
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

function TwinPreview({ twin }: { twin: CourseTwinCatalogueItem }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  return (
    <div
      className="relative aspect-[16/7] overflow-hidden bg-muted"
      aria-label={`${twin.name} preview`}
    >
      {twin.previewImageUrl && !failed ? (
        <>
          {!loaded && (
            <p
              role="status"
              className="absolute inset-0 grid place-items-center text-sm text-muted-foreground"
            >
              Loading course preview…
            </p>
          )}
          <Image
            src={twin.previewImageUrl}
            alt={`${twin.name} mapped terrain preview`}
            fill
            unoptimized
            sizes="(max-width: 767px) 100vw, 50vw"
            className="object-cover motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:scale-105"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
          />
        </>
      ) : (
        <div className="grid h-full place-content-center gap-1 p-4 text-center text-sm text-muted-foreground">
          <MapPreviewIcon />
          <p>{failed ? "Preview could not load" : "No preview image available"}</p>
          <p>Course facts and mapped holes are available below.</p>
        </div>
      )}
    </div>
  );
}

function MapPreviewIcon() {
  return <Mountain className="mx-auto size-6" aria-hidden />;
}
