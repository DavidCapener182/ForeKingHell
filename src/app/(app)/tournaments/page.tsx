import Link from "next/link";
import { ChevronRight, Flag } from "lucide-react";
import { AppEmptyState } from "@/components/app/app-empty-state";
import { DataTableFrame, PageHeader, PageShell } from "@/components/premium";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatLabel, getTournamentsPageData } from "@/lib/tournaments";
import { TournamentIndexControls } from "@/app/tournaments/tournament-index-controls";
import styles from "@/app/tournaments/fixture.module.css";
import boardStyles from "@/app/course-records/course-record-board.module.css";
export const dynamic = "force-dynamic";
type TournamentListItem = Awaited<ReturnType<typeof getTournamentsPageData>>["tournaments"][number];
type TournamentIndexTab = "upcoming" | "active" | "completed";
const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export default async function TournamentsPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; courseId?: string; q?: string; sort?: string }>;
}) {
  const [params, data] = await Promise.all([searchParams, getTournamentsPageData()]);
  const tab = parseTournamentIndexTab(params?.tab);
  const courseId = params?.courseId?.trim() ?? "";
  const q = params?.q?.trim() ?? "";
  const sort =
    params?.sort === "name" || params?.sort === "date"
      ? params.sort
      : tab === "active"
        ? "closing"
        : "date";
  const filtered = data.tournaments.filter(
    (event) =>
      (!courseId || event.courseId === courseId) &&
      `${event.title} ${event.courseName} ${event.teeSetName}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const events = filterTournamentEvents(filtered, tab).sort((a, b) =>
    sort === "name"
      ? a.title.localeCompare(b.title)
      : sort === "closing"
        ? (a.endsAt?.getTime() ?? Infinity) - (b.endsAt?.getTime() ?? Infinity)
        : (a.startsAt?.getTime() ?? 0) - (b.startsAt?.getTime() ?? 0),
  );
  const counts = {
    upcoming: filterTournamentEvents(filtered, "upcoming").length,
    active: filterTournamentEvents(filtered, "active").length,
    completed: filterTournamentEvents(filtered, "completed").length,
  };
  return (
    <PageShell>
      <PageHeader
        mobileArtwork="green"
        title="Tournaments"
        description={`${events.length} ${tab} ${events.length === 1 ? "event" : "events"} in this selection.`}
        actions={
          <Button asChild variant="outline">
            <Link href="/course-records">Course records</Link>
          </Button>
        }
      />
      <TournamentIndexControls
        active={tab}
        courseId={courseId}
        q={q}
        sort={sort}
        courses={data.courseOptions}
        counts={counts}
      >
        {tab === "completed" ? (
          <>
            <div className={boardStyles.desktop}>
              <TournamentEventTable events={events} activeTab={tab} />
            </div>
            <div className={boardStyles.mobile}>
              <TournamentFixtures events={events} activeTab={tab} />
            </div>
          </>
        ) : (
          <TournamentFixtures events={events} activeTab={tab} />
        )}
        <p role="status" className="mt-3 text-xs text-muted-foreground">
          {events.length} {tab} {events.length === 1 ? "event matches" : "events match"} the
          selected filters · {events.filter((event) => event.viewerEntered).length} entered · Latest
          80 events
        </p>
      </TournamentIndexControls>
    </PageShell>
  );
}
function TournamentEventTable({
  events,
  activeTab,
}: {
  events: TournamentListItem[];
  activeTab: TournamentIndexTab;
}) {
  return (
    <DataTableFrame mainTable mainTableLabel="Tournament event list" stickyFirstColumn>
      <Table aria-describedby="tournament-event-list-summary">
        <TableCaption id="tournament-event-list-summary" className="sr-only">
          {tournamentTabHeading(activeTab)} showing event name, venue, dates, format, status,
          entries and your state.
        </TableCaption>
        <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-muted">
          <TableRow>
            <TableHead className="sticky left-0 z-20 min-w-72 bg-muted">Event</TableHead>
            <TableHead className="min-w-56">Venue / course</TableHead>
            <TableHead className="min-w-44">Dates</TableHead>
            <TableHead>Format</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Entries</TableHead>
            <TableHead className="min-w-40">Your state</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {events.length > 0 ? (
            events.map((event) => (
              <TableRow key={event.id} className="group" data-tournament-event-row>
                <TableCell className="sticky left-0 z-10 min-w-72 bg-card py-4">
                  <Link
                    href={`/tournaments/${event.id}`}
                    prefetch={false}
                    className="flex min-h-11 items-center justify-between gap-3 font-semibold whitespace-normal group-hover:text-primary"
                  >
                    {event.title}
                    <span className="inline-flex items-center gap-1 text-sm">
                      Open <ChevronRight className="size-4" aria-hidden />
                    </span>
                  </Link>
                  <p className="mt-1 max-w-72 break-words whitespace-normal text-xs text-muted-foreground">
                    {event.description || tournamentTypeLabel(event)}
                  </p>
                </TableCell>
                <TableCell className="py-4">
                  <span className="font-medium">{event.courseName}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {event.teeSetName}
                  </span>
                </TableCell>
                <TableCell className="py-4">{formatTournamentWindow(event)}</TableCell>
                <TableCell className="py-4">{formatLabel(event.format)}</TableCell>
                <TableCell className="py-4">
                  <EventStatusBadge event={event} />
                </TableCell>
                <TableCell className="py-4 text-right tabular-nums">{event.entryCount}</TableCell>
                <TableCell className="py-4 font-medium">{tournamentYourState(event)}</TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={7} className="p-5">
                <AppEmptyState
                  title={`No ${activeTab} tournaments`}
                  description="No events match this status, course and search in the loaded calendar. Clear filters above or try another event status."
                  primaryAction={
                    activeTab === "active" ? undefined : (
                      <Button asChild variant="outline">
                        <Link href="/tournaments">View active tournaments</Link>
                      </Button>
                    )
                  }
                />
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </DataTableFrame>
  );
}

function TournamentFixtures({
  events,
  activeTab,
}: {
  events: TournamentListItem[];
  activeTab: TournamentIndexTab;
}) {
  return (
    <div className="min-w-0 divide-y overflow-hidden rounded-xl border bg-card">
      {events.length ? (
        events.map((event) => {
          const upcoming = activeTab === "upcoming";
          const date = upcoming ? event.startsAt : event.endsAt;
          const label = upcoming ? "Starts" : activeTab === "active" ? "Closes" : "Ended";
          return (
            <article key={event.id} className={styles.fixture} data-tournament-event-row>
              <div className={styles.date}>
                {date ? (
                  <>
                    <span>{label}</span>
                    <time
                      dateTime={date.toISOString()}
                      aria-label={dateFormatter.format(date) + " UTC"}
                    >
                      <strong>{date.getUTCDate()}</strong>
                      {date.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}
                    </time>
                  </>
                ) : (
                  <Flag aria-hidden className="size-6" />
                )}
              </div>
              <div className={styles.event}>
                <p className="text-xs font-medium text-muted-foreground">
                  {tournamentTypeLabel(event)} · {event.roundCount}{" "}
                  {event.roundCount === 1 ? "round" : "rounds"}
                </p>
                <h2 className="my-1 text-lg leading-tight font-semibold tracking-tight">
                  {event.title}
                </h2>
                <p className="text-sm">
                  {event.courseName} · {event.teeSetName}
                </p>
              </div>
              <div className={styles.entry}>
                <p className="text-sm font-semibold">{tournamentYourState(event)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {event.entryCount} {event.entryCount === 1 ? "entry" : "entries"}
                  {event.directRapsodoRequired ? " · Direct Rapsodo required" : ""}
                  {event.screenshotRequired ? " · Screenshot required" : ""}
                </p>
              </div>
              <Button
                asChild
                variant={activeTab === "active" ? "default" : "outline"}
                className={styles.action}
              >
                <Link href={`/tournaments/${event.id}`} prefetch={false}>
                  {activeTab === "completed" ? "Results" : "Open"}
                  <span className="sr-only"> {event.title}</span>
                  <ChevronRight aria-hidden />
                </Link>
              </Button>
              <details className={styles.more}>
                <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-sm font-medium">
                  <ChevronRight aria-hidden className="size-4" /> Event details
                </summary>
                <div className="grid gap-2 pb-3 text-sm">
                  <p>{event.description || tournamentTypeLabel(event)}</p>
                  <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <EventFact label="Dates (UTC)" value={formatTournamentWindow(event)} />
                    <EventFact label="Format" value={formatLabel(event.format)} />
                    <EventFact label="Visibility" value={event.visibility} />
                    <EventFact label="Event status" value={event.status} />
                  </dl>
                </div>
              </details>
            </article>
          );
        })
      ) : (
        <p className="rounded-xl border p-4">
          No {activeTab} events match this filter. Change the status or clear the filters above.
        </p>
      )}
    </div>
  );
}
function EventFact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

function EventStatusBadge({ event }: { event: TournamentListItem }) {
  const state = tournamentEventState(event);
  return (
    <Badge variant={state === "active" ? "secondary" : "outline"}>
      {state === "active"
        ? "Active"
        : state === "completed"
          ? event.status === "cancelled"
            ? "Cancelled"
            : "Completed / closed"
          : "Upcoming"}
    </Badge>
  );
}

function filterTournamentEvents(events: TournamentListItem[], tab: TournamentIndexTab) {
  return events.filter((event) => tournamentEventState(event) === tab);
}

function tournamentEventState(event: TournamentListItem): TournamentIndexTab {
  const now = Date.now();
  const status = event.status.toLowerCase();
  if (
    status === "cancelled" ||
    status === "completed" ||
    status === "closed" ||
    status === "finished" ||
    Boolean(event.endsAt && event.endsAt.getTime() < now)
  ) {
    return "completed";
  }
  if (
    status === "draft" ||
    status === "scheduled" ||
    status === "upcoming" ||
    Boolean(event.startsAt && event.startsAt.getTime() > now)
  ) {
    return "upcoming";
  }
  return "active";
}

function tournamentYourState(event: TournamentListItem) {
  if (!event.viewerEntered) {
    return "Not entered";
  }
  if (event.viewerRoundsDue === 0) {
    return event.viewerRank ? `Finished · #${event.viewerRank}` : "Rounds complete";
  }
  const prefix = event.viewerRank ? `#${event.viewerRank} · ` : "";
  return `${prefix}${event.viewerRoundsDue} round${event.viewerRoundsDue === 1 ? "" : "s"} due`;
}

function tournamentTypeLabel(event: TournamentListItem) {
  if (event.scheduleEyebrow) return event.scheduleEyebrow;
  if (event.scheduleKind === "daily") return "Daily tournament";
  if (event.scheduleKind === "weekly") return "Weekly open";
  if (event.scheduleKind === "monthly") return "Monthly major";
  return event.visibility === "public" ? "Public tournament" : "Private tournament";
}

function formatTournamentWindow(event: TournamentListItem) {
  const startsAt = event.startsAt ? dateFormatter.format(event.startsAt) : "Open";
  const endsAt = event.endsAt ? dateFormatter.format(event.endsAt) : "No closing date";
  return event.startsAt && event.endsAt && startsAt === endsAt
    ? startsAt
    : `${startsAt} – ${endsAt}`;
}

function tournamentTabHeading(tab: TournamentIndexTab) {
  if (tab === "upcoming") return "Upcoming tournaments";
  if (tab === "completed") return "Completed tournaments";
  return "Active tournaments";
}

function parseTournamentIndexTab(value?: string): TournamentIndexTab {
  if (value === "upcoming" || value === "completed") return value;
  if (value === "past") return "completed";
  return "active";
}
