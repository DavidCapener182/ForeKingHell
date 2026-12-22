"use client";
import { CourseScenePhoto } from "@/app/course-twins/course-scene-photo";
import Link from "next/link";
import { AppEmptyState } from "@/components/app/app-empty-state";
import { useActionState, useState } from "react";
import type { RoundCreationState } from "@/app/rounds/actions";
import { useFormStatus } from "react-dom";
import type { RoundCourseOption } from "./new-round-form";
import { MobileLargeTitle } from "@/components/app/mobile-screen";
import { Button } from "@/components/ui/button";
import styles from "@/components/app/mobile-companion.module.css";
export function MobileStartRound({
  courses,
  courseId,
  teeSetId,
  creationId,
  action,
}: {
  courses: RoundCourseOption[];
  courseId?: string;
  teeSetId?: string;
  creationId: string;
  action: (state: RoundCreationState, data: FormData) => Promise<RoundCreationState>;
}) {
  const [requestId] = useState(creationId);
  const [result, formAction, pending] = useActionState(action, { error: null });
  const [selectedCourse, setCourse] = useState(
    courses.find((course) => course.id === courseId)?.id ?? courses[0]?.id ?? "",
  );
  const course = courses.find((course) => course.id === selectedCourse);
  const [search, setSearch] = useState("");
  const [teeChanged, setTeeChanged] = useState(false);
  const [selectedTee, setTee] = useState(
    course?.teeSets.find((tee) => tee.id === teeSetId)?.id ?? course?.teeSets[0]?.id ?? "",
  );
  const tee = course?.teeSets.find((tee) => tee.id === selectedTee);
  if (!courses.length)
    return (
      <div className="grid min-w-0 gap-4">
        <MobileLargeTitle title="Start round" />
        <AppEmptyState
          title="Set up your course first"
          description="A round needs a saved course and tee set. Add a course, then check its hole pars and yardages before starting."
          primaryAction={
            <Button asChild className="min-h-11">
              <Link href="/courses/new">Add course</Link>
            </Button>
          }
          secondaryAction={
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/courses">Review course library</Link>
            </Button>
          }
        />
      </div>
    );
  return (
    <div className="grid min-w-0 gap-3" data-mobile-start-round>
      <MobileLargeTitle title="Start round" />
      <form
        action={formAction}
        className="grid min-w-0 gap-3"
        onReset={(event) => event.preventDefault()}
      >
        <input type="hidden" name="creationId" value={requestId} />
        <input type="hidden" name="roundStatus" value="in_progress" />
        <input type="hidden" name="teeSetId" value={tee?.id ?? ""} />
        <input type="hidden" name="holeCount" value={tee?.holes.length ?? 0} />
        <fieldset disabled={pending} className={`${styles.setup} ${styles.roundSetup}`}>
          <label>
            <span>
              Search<span className="sr-only"> courses</span>
            </span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Course name"
            />
          </label>
          <label>
            Course
            <select
              value={selectedCourse}
              onChange={(event) => {
                setCourse(event.target.value);
                setTee("");
                setTeeChanged(true);
              }}
            >
              {courses
                .filter(
                  (item) =>
                    item.id === selectedCourse ||
                    item.name.toLowerCase().includes(search.toLowerCase()),
                )
                .map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Tee
            <select
              required
              value={tee?.id ?? ""}
              onChange={(event) => {
                setTee(event.target.value);
                setTeeChanged(false);
              }}
            >
              <option value="">Choose a tee</option>
              {course?.teeSets.map((tee) => (
                <option key={tee.id} value={tee.id}>
                  {tee.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date
            <input
              name="date"
              type="date"
              required
              defaultValue={new Date().toLocaleDateString("en-CA")}
            />
          </label>
        </fieldset>
        <section
          className="overflow-hidden rounded-2xl border bg-card"
          aria-label="Selected course"
        >
          <CourseScenePhoto courseId={course?.id}>
            <div className="grid gap-1 p-4 [@media(max-height:680px)]:gap-0 [@media(max-height:680px)]:px-3 [@media(max-height:680px)]:py-2">
              <h2 className="break-words text-xl font-bold tracking-tight [@media(max-height:680px)]:text-lg [@media(max-height:680px)]:leading-tight">
                {course?.name ?? "No course selected"}
              </h2>
              <p className="text-sm">{tee?.name ?? "Choose a tee"}</p>
              {tee?.holes.length ? (
                <p className="mt-0.5 text-sm font-semibold tabular-nums">
                  {tee.holes.length} holes · Par {tee.par}
                  {tee.yards ? ` · ${tee.yards.toLocaleString("en-GB")} yd` : ""}
                </p>
              ) : null}
            </div>
          </CourseScenePhoto>
        </section>
        {teeChanged && (
          <p role="status" className="text-sm text-muted-foreground">
            Course changed. Choose a tee for this course before starting.
          </p>
        )}
        {!tee?.holes.length && (
          <div className="grid gap-2">
            <p className="text-sm text-muted-foreground">
              {tee
                ? "This tee has no saved holes yet. Review its pars and yardages before starting."
                : "Choose a tee with saved hole pars and yardages before starting."}
            </p>
            {course ? (
              <Button asChild variant="outline" className="min-h-11 w-fit">
                <Link href={`/courses/${course.id}/holes`}>Review course and tee setup</Link>
              </Button>
            ) : null}
          </div>
        )}
        <div hidden>
          {tee?.holes.map((hole, index) => (
            <span key={hole.holeNumber}>
              {Object.entries({
                holeNumber: hole.holeNumber,
                par: hole.par,
                yards: hole.yards,
                strokeIndex: hole.strokeIndex,
              }).map(([key, value]) => (
                <input key={key} type="hidden" name={`${key}-${index}`} value={value ?? ""} />
              ))}
            </span>
          ))}
        </div>
        <StartButton disabled={!tee?.holes.length} />
        {result.error ? (
          <p role="alert" className="text-sm text-destructive">
            {result.error}
          </p>
        ) : null}
      </form>
      <Button asChild variant="ghost" className="min-h-12">
        <Link
          href={`/rounds/new?${new URLSearchParams({ mode: "history", ...(course ? { courseId: course.id } : {}), ...(tee ? { teeSetId: tee.id } : {}) })}`}
        >
          Enter a completed round
        </Link>
      </Button>
    </div>
  );
}
function StartButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="min-h-14 rounded-2xl text-base" disabled={disabled || pending}>
      {pending ? "Starting…" : "Start round"}
    </Button>
  );
}
