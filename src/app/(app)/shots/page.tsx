import { currentBagClubs, shotFilterClubTypes } from "@/lib/club-format";
import styles from "@/app/shots/shot-explorer.module.css";
import {
  assessFlightEvidence,
  directionIsUsable,
  type SessionDataConfidence,
} from "@/lib/session-data-confidence";
import { getRequestAppSurface } from "@/lib/app-surface-server";
import { MobileShotExplorer } from "@/app/shots/mobile-shot-explorer";
import { shotReviewStatuses } from "@/lib/shot-review";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Database, Upload } from "lucide-react";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  lte,
  not,
  notInArray,
  or,
  sql,
} from "drizzle-orm";

import { AppEmptyState } from "@/components/app/app-empty-state";
import {
  DesktopTableWorkbenchControls,
  type DesktopSavedViewSuggestion,
  type DesktopWorkbenchColumn,
} from "@/components/app/desktop-workbench";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { PageHeader, PageShell } from "@/components/premium";
import { ShotFilterToolbar } from "@/app/shots/shot-filter-toolbar";
import {
  ShotsMasterDetailTable,
  type ShotMasterDetailRow,
  type ShotMiniDispersionPoint,
  type ShotTableSort,
} from "@/app/shots/shots-master-detail-table";
import {
  clubs,
  importRows,
  rapsodoSyncSessions,
  sessions,
  shotReviewEvents,
  shots,
} from "@/db/schema";
import { getDb } from "@/db/client";
import { formatClubIdentityLabel, formatClubType, isTrackedClubType } from "@/lib/club-format";
import { isPlaywrightE2eAuthBypassEnabled, requireCurrentUserId } from "@/lib/current-user";
import {
  excludedRecordQualityTags,
  excludedRecordShotCategories,
  recordEligibility,
  type RecordEligibilityReason,
} from "@/lib/shot-records";
import {
  effectiveShotReviewStatus,
  shotReviewStatusLabel,
  type ShotReviewSource,
  type ShotReviewStatus,
} from "@/lib/shot-review";
import { reportServerFailure } from "@/lib/server-observability";
import { isPermanentShotDeletionRestricted } from "@/lib/shot-deletion";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

type ShotFilters = {
  shotId: string;
  page: number;
  review: ShotReviewStatus | "";
  club: string;
  sessionId: string;
  category: string;
  q: string;
  from: string;
  to: string;
  trust: "all" | "trusted" | "untrusted";
  sort: ShotSortMetric;
  dir: ShotSortDirection;
  group: "none" | "club" | "session";
};

const PAGE_SIZE = 50;

const shotWorkbenchColumns: DesktopWorkbenchColumn[] = [
  { id: "club", label: "Club", locked: true },
  { id: "carry", label: "Carry" },
  { id: "total", label: "Total" },
  { id: "side", label: "Side" },
  { id: "ballSpeed", label: "Ball speed" },
  { id: "launch", label: "Launch" },
  { id: "trust", label: "Evidence" },
  { id: "type", label: "Shot type" },
  { id: "shot", label: "Shot #" },
  { id: "file", label: "Session" },
  { id: "date", label: "Date" },
  { id: "advanced", label: "Actions", locked: true },
];

const shotSuggestedViews: DesktopSavedViewSuggestion[] = [
  {
    title: "Trusted driver evidence",
    href: "/shots?club=driver&trust=trusted",
    detail: "Decision-grade driver rows only.",
  },
  {
    title: "7 iron stock shots",
    href: "/shots?club=7i&category=full&trust=trusted",
    detail: "Clean approach evidence for stock carry checks.",
  },
  {
    title: "Rows needing review",
    href: "/shots?trust=untrusted",
    detail: "Source rows excluded from trusted calculations.",
  },
];

const shotSortMetrics = [
  "recent",
  "shot",
  "carry",
  "total",
  "side",
  "launch",
  "ballSpeed",
  "clubSpeed",
  "launchDirection",
  "apex",
  "attack",
  "path",
  "face",
  "descent",
  "smash",
] as const;

type ShotSortMetric = (typeof shotSortMetrics)[number];
type ShotSortDirection = "asc" | "desc";

const shotSortLabels: Record<ShotSortMetric, string> = {
  recent: "Date",
  shot: "Shot",
  carry: "Carry",
  total: "Total",
  side: "Side",
  launch: "Launch",
  ballSpeed: "Ball speed",
  clubSpeed: "Club speed",
  launchDirection: "Direction",
  apex: "Apex",
  attack: "Attack",
  path: "Path",
  face: "Face angle",
  descent: "Descent",
  smash: "Smash",
};

const numberFormatter = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const integerFormatter = new Intl.NumberFormat("en-GB");

export default async function ShotsPage({ searchParams }: { searchParams: SearchParams }) {
  const surface = await getRequestAppSurface();
  const filters = parseFilters(await searchParams);
  const {
    stats,
    sessionSummaries,
    savedShots,
    dispersionShots,
    totalFilteredShots,
    clubsForFilter,
    correctionClubs,
    categories,
  } = await getShotDatabase(filters);
  const totalPages = Math.max(1, Math.ceil(totalFilteredShots / PAGE_SIZE));

  if (filters.page > totalPages) redirect(pageHref(filters, totalPages));

  const activeFilterChips = buildShotFilterSummary(filters, clubsForFilter, sessionSummaries);
  const currentViewLabel =
    activeFilterChips.length > 0 ? activeFilterChips.join(" + ") : "All shots · newest first";
  const desktopShotRows = savedShots.map(serializeShotForMasterDetail);
  const desktopShotSorts = buildShotTableSorts(filters);
  const dispersionPoints = dispersionShots.flatMap((shot) =>
    typeof shot.carryYd === "number" &&
    Number.isFinite(shot.carryYd) &&
    typeof shot.sideCarryYd === "number" &&
    Number.isFinite(shot.sideCarryYd)
      ? [
          serializeMiniDispersionPoint({
            ...shot,
            carryYd: shot.carryYd,
            sideCarryYd: shot.sideCarryYd,
          }),
        ]
      : [],
  );

  return (
    <PageShell contentClassName="gap-4 lg:gap-4">
      <PageHeader
        title="Shots"
        mobileArtwork="range"
        compactMobileSummary
        description={`${integerFormatter.format(totalFilteredShots)} matching ${totalFilteredShots === 1 ? "shot" : "shots"}`}
        actions={
          <Button asChild>
            <Link href="/import">
              <Upload className="size-4" aria-hidden />
              Import
            </Link>
          </Button>
        }
        metrics={[
          { label: "Saved shots", value: integerFormatter.format(stats.shotCount) },
          { label: "Sessions", value: integerFormatter.format(stats.sessionCount) },
          { label: "Clubs", value: integerFormatter.format(stats.clubCount) },
        ]}
      />
      <ShotFilterToolbar
        key={JSON.stringify(filters)}
        initial={{
          q: filters.q,
          review: filters.review,
          shotId: filters.shotId,
          club: filters.club,
          sessionId: filters.sessionId,
          category: filters.category,
          from: filters.from,
          to: filters.to,
          trust: filters.trust,
          sort: filters.sort,
          dir: filters.dir,
          group: filters.group,
        }}
        clubs={clubsForFilter.map((club) => ({ value: club, label: formatClubType(club) }))}
        sessions={sessionSummaries.map((session) => ({
          value: session.id,
          label: session.fileName ?? formatDate(session.date),
        }))}
        categories={categories.map((category) => ({
          value: category,
          label: formatSessionType(category),
        }))}
        sortOptions={shotSortMetrics.map((metric) => ({
          value: metric,
          label: shotSortLabels[metric],
        }))}
        resultLabel={`${integerFormatter.format(totalFilteredShots)} matching`}
      />
      {filters.shotId ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
          data-single-shot-evidence
        >
          <p className="text-sm font-medium">
            {savedShots.length
              ? "Showing the exact shot behind your record"
              : "This shot is unavailable in your account"}
          </p>
          <Link
            className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline"
            href={shotsHref({ ...filters, shotId: "", page: 1 })}
          >
            Show all shots in this session
          </Link>
        </div>
      ) : null}
      <div className={surface === "workbench" ? styles.compactRows : undefined}>
        <MobileShotExplorer
          accountShotCount={stats.shotCount}
          correctionClubs={correctionClubs}
          shots={desktopShotRows}
          filters={filters}
          total={totalFilteredShots}
          page={filters.page}
          pages={totalPages}
          previousHref={pageHref(filters, Math.max(1, filters.page - 1))}
          nextHref={pageHref(filters, Math.min(totalPages, filters.page + 1))}
          clubs={clubsForFilter.map((value) => ({ value, label: formatClubType(value) }))}
          sessions={sessionSummaries.map((session) => ({
            value: session.id,
            label: session.fileName ?? formatDate(session.date),
          }))}
          categories={categories.map((value) => ({ value, label: formatSessionType(value) }))}
        />
      </div>

      {surface === "workbench" ? (
        <div className={styles.workbench} data-shots-desktop-workbench>
          {stats.shotCount === 0 ? (
            <AppEmptyState
              className="min-h-[34rem]"
              icon={<Database className="size-6" aria-hidden />}
              title="Import your first measured shots"
              description="Import a session to search your shots by club, date or distance."
              primaryAction={
                <Button asChild>
                  <Link href="/import">Import shot data</Link>
                </Button>
              }
              secondaryAction={
                <Button asChild variant="outline">
                  <Link href="/providers">Connect Rapsodo</Link>
                </Button>
              }
            />
          ) : (
            <>
              <Card id="shots" className="min-w-0 overflow-hidden py-0 scroll-mt-40">
                <CardHeader className="gap-3 border-b px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle className="text-base">Evidence table</CardTitle>
                      <CardDescription className="mt-0.5 text-xs">
                        Page {filters.page} of {totalPages} ·{" "}
                        {integerFormatter.format(totalFilteredShots)} rows
                      </CardDescription>
                    </div>
                    <ShotPagination filters={filters} totalPages={totalPages} />
                  </div>
                  <DesktopTableWorkbenchControls
                    viewKey="shots"
                    scope="shots"
                    currentViewLabel={currentViewLabel}
                    resultLabel={`${integerFormatter.format(totalFilteredShots)} rows`}
                    columns={shotWorkbenchColumns}
                    suggestedViews={shotSuggestedViews}
                    exportTableId="shots"
                    exportFileName="forekinghell-shots-view.csv"
                  />
                </CardHeader>
                <CardContent className="grid min-w-0 gap-3 p-3">
                  <ShotsMasterDetailTable
                    shots={desktopShotRows}
                    correctionClubs={correctionClubs}
                    sorts={desktopShotSorts}
                    groupBy={filters.group}
                    dispersionClubLabel={filters.club ? formatClubType(filters.club) : undefined}
                    dispersionShots={filters.club ? dispersionPoints : []}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                    <p className="text-xs text-muted-foreground">
                      Showing {totalFilteredShots ? (filters.page - 1) * PAGE_SIZE + 1 : 0}–
                      {Math.min(filters.page * PAGE_SIZE, totalFilteredShots)} of{" "}
                      {integerFormatter.format(totalFilteredShots)} matching shots. Export includes
                      this page’s visible columns only. Sort applies to all matching shots. Use
                      Up/Down to move and Enter to inspect.
                    </p>
                    <ShotPagination filters={filters} totalPages={totalPages} />
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      ) : null}
    </PageShell>
  );
}

function ShotPagination({ filters, totalPages }: { filters: ShotFilters; totalPages: number }) {
  return (
    <Pagination className="mx-0 w-auto justify-end">
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            href={pageHref(filters, Math.max(1, filters.page - 1))}
            aria-disabled={filters.page <= 1}
            tabIndex={filters.page <= 1 ? -1 : undefined}
            className={filters.page <= 1 ? "pointer-events-none opacity-45" : undefined}
          />
        </PaginationItem>
        <PaginationItem>
          <span className="px-2 text-xs font-medium tabular-nums">
            {filters.page} / {totalPages}
          </span>
        </PaginationItem>
        <PaginationItem>
          <PaginationNext
            href={pageHref(filters, Math.min(totalPages, filters.page + 1))}
            aria-disabled={filters.page >= totalPages}
            tabIndex={filters.page >= totalPages ? -1 : undefined}
            className={filters.page >= totalPages ? "pointer-events-none opacity-45" : undefined}
          />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

type SavedShotRow = {
  id: string;
  sessionId: string;
  sessionSource: string;
  sessionType: string;
  sessionPlayContext: string;
  sessionCourseId: string | null;
  providerKind: string | null;
  providerSessionMode: string | null;
  fileName: string | null;
  shotAt: Date;
  shotNumber: number | null;
  courseHoleNumber: number | null;
  courseHoleShotNumber: number | null;
  clubType: string;
  clubBrand: string | null;
  clubModel: string | null;
  carryYd: number | null;
  totalYd: number | null;
  ballSpeedMph: number | null;
  clubSpeedMph: number | null;
  launchAngleDeg: number | null;
  launchDirectionDeg: number | null;
  apexFt: number | null;
  sideCarryYd: number | null;
  attackAngleDeg: number | null;
  clubPathDeg: number | null;
  faceAngleDeg: number | null;
  descentAngleDeg: number | null;
  smashFactor: number | null;
  spinRate: number | null;
  spinAxis: number | null;
  shotShape: string | null;
  shotCategory: string;
  qualityTag: string | null;
  reviewStatus: ShotReviewStatus;
  reviewReason: string | null;
  reviewConfidence: number | null;
  reviewSource: ShotReviewSource | null;
  reviewedAt: Date | null;
  clubDataEstType: string | null;
  sourceRawJson: Record<string, string>;
  reviewEvents: SavedShotReviewEvent[];
};

type SavedShotReviewEvent = {
  id: string;
  previousStatus: ShotReviewStatus;
  status: ShotReviewStatus;
  reason: string;
  confidence: number;
  source: ShotReviewSource;
  previousQualityTag: string | null;
  resultingQualityTag: string | null;
  createdAt: Date;
};

async function getShotDatabase(filters: ShotFilters) {
  try {
    return await getLiveShotDatabase(filters);
  } catch (error) {
    if (isPlaywrightE2eAuthBypassEnabled()) {
      reportServerFailure("shots_e2e_fallback", error, {
        "app.route": "/shots",
        "app.fallback": "empty_shot_database",
      });
      return emptyShotDatabase();
    }
    throw error;
  }
}

async function getLiveShotDatabase(filters: ShotFilters) {
  const db = getDb();
  const userId = await requireCurrentUserId();
  const where = buildShotWhere(filters, userId);

  const [
    [shotCount],
    [rawRowCount],
    [sessionCount],
    clubRows,
    sessionRows,
    [filteredCount],
    savedShots,
    dispersionShots,
  ] = await Promise.all([
    db.select({ value: count() }).from(shots).where(eq(shots.userId, userId)),
    db.select({ value: count() }).from(importRows).where(eq(importRows.userId, userId)),
    db.select({ value: count() }).from(sessions).where(eq(sessions.userId, userId)),
    db
      .select({
        id: clubs.id,
        type: clubs.type,
        brand: clubs.brand,
        model: clubs.model,
        active: clubs.active,
      })
      .from(clubs)
      .where(eq(clubs.userId, userId))
      .orderBy(asc(clubs.type)),
    db
      .select({
        id: sessions.id,
        fileName: sessions.fileName,
        type: sessions.type,
        date: sessions.date,
      })
      .from(sessions)
      .where(eq(sessions.userId, userId))
      .orderBy(desc(sessions.date), asc(sessions.fileName)),
    db
      .select({ value: count() })
      .from(shots)
      .innerJoin(sessions, eq(shots.sessionId, sessions.id))
      .where(where),
    db
      .select({
        id: shots.id,
        sessionId: shots.sessionId,
        sessionSource: sessions.source,
        sessionType: sessions.type,
        sessionPlayContext: sessions.playContext,
        sessionCourseId: sessions.courseId,
        fileName: sessions.fileName,
        shotAt: shots.shotAt,
        shotNumber: shots.shotNumber,
        courseHoleNumber: shots.courseHoleNumber,
        courseHoleShotNumber: shots.courseHoleShotNumber,
        clubType: shots.clubType,
        clubBrand: clubs.brand,
        clubModel: clubs.model,
        carryYd: shots.carryYd,
        totalYd: shots.totalYd,
        ballSpeedMph: shots.ballSpeedMph,
        clubSpeedMph: shots.clubSpeedMph,
        launchAngleDeg: shots.launchAngleDeg,
        launchDirectionDeg: shots.launchDirectionDeg,
        apexFt: shots.apexFt,
        sideCarryYd: shots.sideCarryYd,
        attackAngleDeg: shots.attackAngleDeg,
        clubPathDeg: shots.clubPathDeg,
        faceAngleDeg: shots.faceAngleDeg,
        descentAngleDeg: shots.descentAngleDeg,
        smashFactor: shots.smashFactor,
        spinRate: shots.spinRate,
        spinAxis: shots.spinAxis,
        shotShape: shots.shotShape,
        shotCategory: shots.shotCategory,
        qualityTag: shots.qualityTag,
        reviewStatus: shots.reviewStatus,
        reviewReason: shots.reviewReason,
        reviewConfidence: shots.reviewConfidence,
        reviewSource: shots.reviewSource,
        reviewedAt: shots.reviewedAt,
        clubDataEstType: shots.clubDataEstType,
        sourceRawJson: shots.sourceRawJson,
        dataConfidence: sessions.dataConfidenceJson,
      })
      .from(shots)
      .innerJoin(sessions, eq(shots.sessionId, sessions.id))
      .innerJoin(clubs, eq(shots.clubId, clubs.id))
      .where(where)
      .orderBy(...shotOrderBy(filters))
      .limit(PAGE_SIZE)
      .offset((filters.page - 1) * PAGE_SIZE),
    db
      .select({
        id: shots.id,
        carryYd: shots.carryYd,
        sideCarryYd: shots.sideCarryYd,
        totalYd: shots.totalYd,
        qualityTag: shots.qualityTag,
        reviewStatus: shots.reviewStatus,
        shotCategory: shots.shotCategory,
        sessionSource: sessions.source,
        dataConfidence: sessions.dataConfidenceJson,
      })
      .from(shots)
      .innerJoin(sessions, eq(shots.sessionId, sessions.id))
      .where(where)
      .orderBy(desc(shots.shotAt))
      .limit(90),
  ]);

  const savedSessionIds = [...new Set(savedShots.map((shot) => shot.sessionId))];
  const [reviewEventRows, providerSessionRows] = await Promise.all([
    savedShots.length > 0
      ? db
          .select({
            id: shotReviewEvents.id,
            shotId: shotReviewEvents.shotId,
            previousStatus: shotReviewEvents.previousStatus,
            status: shotReviewEvents.status,
            reason: shotReviewEvents.reason,
            confidence: shotReviewEvents.confidence,
            source: shotReviewEvents.source,
            previousQualityTag: shotReviewEvents.previousQualityTag,
            resultingQualityTag: shotReviewEvents.resultingQualityTag,
            createdAt: shotReviewEvents.createdAt,
          })
          .from(shotReviewEvents)
          .where(
            and(
              eq(shotReviewEvents.userId, userId),
              inArray(
                shotReviewEvents.shotId,
                savedShots.map((shot) => shot.id),
              ),
            ),
          )
          .orderBy(desc(shotReviewEvents.createdAt))
      : Promise.resolve([]),
    savedSessionIds.length > 0
      ? db
          .select({
            sessionId: rapsodoSyncSessions.importedSessionId,
            providerKind: rapsodoSyncSessions.providerKind,
            providerSessionMode: rapsodoSyncSessions.providerSessionMode,
          })
          .from(rapsodoSyncSessions)
          .where(
            and(
              eq(rapsodoSyncSessions.userId, userId),
              inArray(rapsodoSyncSessions.importedSessionId, savedSessionIds),
            ),
          )
          .orderBy(desc(rapsodoSyncSessions.updatedAt))
      : Promise.resolve([]),
  ]);
  const reviewEventsByShotId = new Map<string, SavedShotReviewEvent[]>();
  for (const event of reviewEventRows) {
    const current = reviewEventsByShotId.get(event.shotId) ?? [];
    current.push(event);
    reviewEventsByShotId.set(event.shotId, current);
  }
  const providerMetadataBySessionId = new Map<
    string,
    { providerKind: string; providerSessionMode: string | null }
  >();
  for (const providerSession of providerSessionRows) {
    if (providerSession.sessionId && !providerMetadataBySessionId.has(providerSession.sessionId)) {
      providerMetadataBySessionId.set(providerSession.sessionId, {
        providerKind: providerSession.providerKind,
        providerSessionMode: providerSession.providerSessionMode,
      });
    }
  }

  return {
    stats: {
      shotCount: shotCount?.value ?? 0,
      rawRowCount: rawRowCount?.value ?? 0,
      sessionCount: sessionCount?.value ?? 0,
      clubCount: clubRows.filter((club) => isTrackedClubType(club.type)).length,
    },
    sessionSummaries: sessionRows,
    savedShots: savedShots.map((shot) => ({
      ...shot,
      providerKind: providerMetadataBySessionId.get(shot.sessionId)?.providerKind ?? null,
      providerSessionMode:
        providerMetadataBySessionId.get(shot.sessionId)?.providerSessionMode ?? null,
      reviewEvents: reviewEventsByShotId.get(shot.id) ?? [],
    })),
    dispersionShots,
    totalFilteredShots: filteredCount?.value ?? 0,
    correctionClubs: currentBagClubs(clubRows).map((club) => ({
      value: club.id,
      label: [formatClubType(club.type), club.brand, club.model].filter(Boolean).join(" · "),
    })),
    clubsForFilter: shotFilterClubTypes(clubRows, filters.club),
    categories: ["tee", "approach", "pitch", "chip", "full", "recovery"],
  };
}

function emptyShotDatabase() {
  return {
    stats: { shotCount: 0, rawRowCount: 0, sessionCount: 0, clubCount: 0 },
    sessionSummaries: [],
    savedShots: [] as SavedShotRow[],
    dispersionShots: [],
    totalFilteredShots: 0,
    clubsForFilter: [],
    correctionClubs: [],
    categories: ["tee", "approach", "pitch", "chip", "full", "recovery"],
  };
}

function buildShotWhere(filters: ShotFilters, userId: string) {
  const clauses = [eq(shots.userId, userId), eq(sessions.userId, userId)];

  if (filters.review) clauses.push(eq(shots.reviewStatus, filters.review));
  if (filters.club) clauses.push(eq(shots.clubType, filters.club));
  if (filters.sessionId) clauses.push(eq(shots.sessionId, filters.sessionId));
  if (filters.shotId) clauses.push(eq(shots.id, filters.shotId));
  if (filters.category) clauses.push(eq(shots.shotCategory, filters.category));
  if (filters.q) {
    clauses.push(
      sql`(${sessions.fileName} ilike ${`%${filters.q}%`} or ${sessions.courseName} ilike ${`%${filters.q}%`})`,
    );
  }
  if (filters.from) clauses.push(gte(shots.shotAt, new Date(`${filters.from}T00:00:00.000Z`)));
  if (filters.to) clauses.push(lte(shots.shotAt, new Date(`${filters.to}T23:59:59.999Z`)));

  const trusted = trustedShotWhere();
  if (filters.trust === "trusted") clauses.push(trusted);
  if (filters.trust === "untrusted") clauses.push(not(trusted));

  return and(...clauses);
}

function trustedShotWhere() {
  const normalizedQualityTag = sql<string>`lower(trim(coalesce(${shots.qualityTag}, '')))`;
  const normalizedShotCategory = sql<string>`lower(trim(coalesce(${shots.shotCategory}, '')))`;
  const normalizedSessionSource = sql<string>`lower(trim(coalesce(${sessions.source}, '')))`;

  return and(
    gt(sql<number>`coalesce(${shots.totalYd}, ${shots.carryYd}, 0)`, 0),
    or(
      eq(shots.reviewStatus, "restored"),
      and(
        eq(shots.reviewStatus, "included"),
        sql`${normalizedQualityTag} not like 'exclude%'`,
        notInArray(normalizedQualityTag, [...excludedRecordQualityTags]),
        notInArray(normalizedShotCategory, ["warm-up", "warmup", "warm_up"]),
      ),
    ),
    or(
      notInArray(normalizedShotCategory, [...excludedRecordShotCategories]),
      and(
        eq(shots.reviewStatus, "restored"),
        inArray(normalizedShotCategory, ["warm-up", "warmup", "warm_up"]),
      ),
    ),
    notInArray(normalizedSessionSource, ["", "manual", "manual_edit"]),
  )!;
}

function shotOrderBy(filters: ShotFilters) {
  if (filters.sort === "recent") {
    return [filters.dir === "asc" ? asc(shots.shotAt) : desc(shots.shotAt), asc(shots.shotNumber)];
  }
  const column = shotSortColumn(filters.sort);
  const primarySort =
    filters.dir === "desc" ? sql`${column} desc nulls last` : sql`${column} asc nulls last`;
  return [primarySort, desc(shots.shotAt), asc(shots.shotNumber)];
}

function shotSortColumn(sort: Exclude<ShotSortMetric, "recent">) {
  switch (sort) {
    case "shot":
      return shots.shotNumber;
    case "carry":
      return shots.carryYd;
    case "total":
      return shots.totalYd;
    case "side":
      return shots.sideCarryYd;
    case "launch":
      return shots.launchAngleDeg;
    case "ballSpeed":
      return shots.ballSpeedMph;
    case "clubSpeed":
      return shots.clubSpeedMph;
    case "launchDirection":
      return shots.launchDirectionDeg;
    case "apex":
      return shots.apexFt;
    case "attack":
      return shots.attackAngleDeg;
    case "path":
      return shots.clubPathDeg;
    case "face":
      return shots.faceAngleDeg;
    case "descent":
      return shots.descentAngleDeg;
    case "smash":
      return shots.smashFactor;
  }
}

function parseFilters(params: Awaited<SearchParams>): ShotFilters {
  const sortParam = first(params.sort);
  const trustParam = first(params.trust);
  const groupParam = first(params.group);

  return {
    page: Math.max(1, Number(first(params.page)) || 1),
    shotId: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      first(params.shotId),
    )
      ? first(params.shotId)
      : "",
    review: shotReviewStatuses.find((status) => status === first(params.review)) ?? "",
    club: allToEmpty(first(params.club)),
    sessionId: allToEmpty(first(params.sessionId)),
    category: allToEmpty(first(params.category)),
    q: first(params.q).trim().slice(0, 120),
    from: dateParam(first(params.from)),
    to: dateParam(first(params.to)),
    trust: trustParam === "trusted" || trustParam === "untrusted" ? trustParam : "all",
    sort: isShotSortMetric(sortParam) ? sortParam : "recent",
    dir: first(params.dir) === "asc" ? "asc" : "desc",
    group: groupParam === "club" || groupParam === "session" ? groupParam : "none",
  };
}

function shotsHref(filters: ShotFilters) {
  const params = new URLSearchParams();
  if (filters.review) params.set("review", filters.review);
  if (filters.page > 1) params.set("page", filters.page.toString());
  if (filters.club) params.set("club", filters.club);
  if (filters.sessionId) params.set("sessionId", filters.sessionId);
  if (filters.shotId) params.set("shotId", filters.shotId);
  if (filters.category) params.set("category", filters.category);
  if (filters.q) params.set("q", filters.q);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.trust !== "all") params.set("trust", filters.trust);
  if (filters.group !== "none") params.set("group", filters.group);
  if (filters.sort !== "recent" || filters.dir !== "desc") {
    params.set("sort", filters.sort);
    if (filters.dir !== "desc") params.set("dir", filters.dir);
  }
  const query = params.toString();
  return query ? `/shots?${query}` : "/shots";
}

function pageHref(filters: ShotFilters, page: number) {
  return shotsHref({ ...filters, page });
}

function sortHref(filters: ShotFilters, sort: ShotSortMetric) {
  const dir = filters.sort === sort && filters.dir === "desc" ? "asc" : "desc";
  return shotsHref({ ...filters, page: 1, sort, dir });
}

function buildShotTableSorts(filters: ShotFilters): ShotTableSort[] {
  const columns: Array<Pick<ShotTableSort, "metric" | "label">> = [
    { metric: "recent", label: "Date" },
    { metric: "shot", label: "Shot" },
    { metric: "carry", label: "Carry" },
    { metric: "total", label: "Total" },
    { metric: "side", label: "Side" },
    { metric: "launch", label: "Launch" },
    { metric: "ballSpeed", label: "Ball mph" },
  ];
  return columns.map((item) => ({
    ...item,
    href: sortHref(filters, item.metric),
    active: filters.sort === item.metric,
    dir: filters.sort === item.metric ? filters.dir : "desc",
  }));
}

function serializeShotForMasterDetail(shot: SavedShotRow): ShotMasterDetailRow {
  const reviewStatus = effectiveShotReviewStatus({
    reviewStatus: shot.reviewStatus,
    qualityTag: shot.qualityTag,
    shotCategory: shot.shotCategory,
  });
  const eligibility = recordEligibility({
    carryYd: shot.carryYd,
    totalYd: shot.totalYd,
    qualityTag: shot.qualityTag,
    reviewStatus,
    shotCategory: shot.shotCategory,
    sessionSource: shot.sessionSource,
  });
  return {
    flightEvidence: assessFlightEvidence(shot),
    id: shot.id,
    sessionId: shot.sessionId,
    shotAtLabel: formatDate(shot.shotAt),
    fileNameLabel: shot.fileName ?? "Untitled session",
    shotNumberLabel: shot.shotNumber?.toString() ?? "--",
    holeLabel: formatHole(shot.courseHoleNumber, shot.courseHoleShotNumber),
    clubLabel: formatClubIdentityLabel({
      type: shot.clubType,
      brand: shot.clubBrand,
      model: shot.clubModel,
    }),
    clubTypeLabel: formatClubType(shot.clubType),
    clubType: shot.clubType,
    shotCategoryLabel: formatSessionType(shot.shotCategory),
    carryLabel: formatMetric(shot.carryYd),
    totalLabel: formatMetric(shot.totalYd),
    sideLabel: formatMetric(shot.sideCarryYd),
    launchLabel: formatMetric(shot.launchAngleDeg),
    ballSpeedLabel: formatMetric(shot.ballSpeedMph),
    clubSpeedLabel: formatMetric(shot.clubSpeedMph),
    launchDirectionLabel: formatMetric(shot.launchDirectionDeg),
    apexLabel: formatMetric(shot.apexFt),
    attackLabel: formatMetric(shot.attackAngleDeg),
    pathLabel: formatMetric(shot.clubPathDeg),
    faceLabel: formatMetric(shot.faceAngleDeg),
    descentLabel: formatMetric(shot.descentAngleDeg),
    smashLabel: formatMetric(shot.smashFactor),
    smashFactor: shot.smashFactor,
    spinRateLabel: formatMetric(shot.spinRate),
    spinAxisLabel: formatMetric(shot.spinAxis),
    estimateLabel: shot.clubDataEstType ? formatSessionType(shot.clubDataEstType) : "Measured",
    shotShapeLabel: shot.shotShape
      ? formatSessionType(shot.shotShape)
      : inferShotShape(shot.sideCarryYd),
    qualityTagLabel: shot.qualityTag ? formatSessionType(shot.qualityTag) : "--",
    reviewStatus,
    reviewStatusLabel: shotReviewStatusLabel(reviewStatus),
    reviewReason: shot.reviewReason,
    reviewConfidenceLabel: formatConfidence(shot.reviewConfidence),
    reviewSourceLabel: shot.reviewSource ? formatSessionType(shot.reviewSource) : "--",
    reviewedAtLabel: shot.reviewedAt ? formatDateTime(shot.reviewedAt) : "--",
    reviewEvents: shot.reviewEvents.map((event) => ({
      id: event.id,
      previousStatusLabel: shotReviewStatusLabel(event.previousStatus),
      statusLabel: shotReviewStatusLabel(event.status),
      reason: event.reason,
      confidenceLabel: formatConfidence(event.confidence),
      sourceLabel: formatSessionType(event.source),
      previousQualityTagLabel: event.previousQualityTag
        ? formatSessionType(event.previousQualityTag)
        : "None",
      resultingQualityTagLabel: event.resultingQualityTag
        ? formatSessionType(event.resultingQualityTag)
        : "None",
      createdAtLabel: formatDateTime(event.createdAt),
    })),
    evidenceStatus: eligibility.trustedEligible ? "trusted" : "untrusted",
    evidenceReasons: eligibility.reasons.map(formatEligibilityReason),
    sideTone: sideCarryTone(shot.sideCarryYd),
    carryYd: shot.carryYd,
    sideCarryYd: shot.sideCarryYd,
    apexFt: shot.apexFt,
    sourceEntries: Object.entries(shot.sourceRawJson ?? {})
      .map(([key, value]) => ({ key, value: String(value) }))
      .sort((left, right) => left.key.localeCompare(right.key)),
    canDeletePermanently: !isPermanentShotDeletionRestricted({
      sessionType: shot.sessionType,
      sessionPlayContext: shot.sessionPlayContext,
      sessionCourseId: shot.sessionCourseId,
      courseHoleNumber: shot.courseHoleNumber,
      providerKind: shot.providerKind,
      providerSessionMode: shot.providerSessionMode,
    }),
  };
}

function serializeMiniDispersionPoint(shot: {
  id: string;
  carryYd: number;
  sideCarryYd: number;
  totalYd: number | null;
  qualityTag: string | null;
  reviewStatus: ShotReviewStatus;
  shotCategory: string;
  sessionSource: string;
  dataConfidence?: SessionDataConfidence | null;
}): ShotMiniDispersionPoint {
  return {
    id: shot.id,
    carryYd: shot.carryYd,
    sideCarryYd: shot.sideCarryYd,
    trusted:
      recordEligibility(shot).trustedEligible && directionIsUsable(shot.dataConfidence, shot.id),
  };
}

function buildShotFilterSummary(
  filters: ShotFilters,
  clubsForFilter: string[],
  sessionSummaries: Array<{ id: string; fileName: string | null; date: Date }>,
) {
  const summary: string[] = [];
  if (filters.shotId) summary.push("Selected record shot");
  const session = sessionSummaries.find((item) => item.id === filters.sessionId);
  if (filters.q) summary.push(`Search ${filters.q}`);
  if (filters.club && clubsForFilter.includes(filters.club))
    summary.push(formatClubType(filters.club));
  if (filters.sessionId) summary.push(session?.fileName ?? "Session");
  if (filters.category) summary.push(formatSessionType(filters.category));
  if (filters.from || filters.to) summary.push(`${filters.from || "Any"}–${filters.to || "Today"}`);
  if (filters.trust !== "all") summary.push(filters.trust === "trusted" ? "Trusted" : "Untrusted");
  if (filters.group !== "none") summary.push(`Grouped by ${filters.group}`);
  if (filters.sort !== "recent") summary.push(`${shotSortLabels[filters.sort]} ${filters.dir}`);
  return summary;
}

function formatEligibilityReason(reason: RecordEligibilityReason) {
  switch (reason) {
    case "missing-distance":
      return "No usable carry or total distance";
    case "non-positive-distance":
      return "Distance is zero or negative";
    case "review-status":
      return "Review status excludes this row";
    case "quality-tag":
      return "Quality flag excludes this row";
    case "shot-category":
      return "Shot type is outside trusted stock evidence";
    case "manual-source":
      return "Manual source requires review";
  }
}

function sideCarryTone(value: number | null): ShotMasterDetailRow["sideTone"] {
  if (value === null) return "slate";
  const offline = Math.abs(value);
  if (offline <= 8) return "green";
  if (offline <= 20) return "amber";
  return "red";
}

function inferShotShape(sideCarryYd: number | null) {
  if (sideCarryYd === null || Math.abs(sideCarryYd) < 4) return "Straight";
  return sideCarryYd < 0 ? "Finishes left" : "Finishes right";
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(value);
}

function formatDateTime(value: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

function formatConfidence(value: number | null) {
  return value === null ? "--" : `${Math.round(value * 100)}%`;
}

function formatMetric(value: number | null) {
  return value === null ? "--" : numberFormatter.format(value);
}

function formatSessionType(value: string) {
  if (value === "real_round") return "Real round";
  if (value === "simulated_course") return "Sim course";
  return value
    .split(/[_-]/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(" ");
}

function formatHole(holeNumber: number | null, holeShotNumber: number | null) {
  if (!holeNumber) return "--";
  return holeShotNumber ? `${holeNumber}.${holeShotNumber}` : holeNumber.toString();
}

function isShotSortMetric(value: string): value is ShotSortMetric {
  return shotSortMetrics.includes(value as ShotSortMetric);
}

function allToEmpty(value: string) {
  return value === "__all" ? "" : value;
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function dateParam(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}
