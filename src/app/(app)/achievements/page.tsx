import { Award, CalendarDays, History } from "lucide-react";
import { getRequestAppSurface } from "@/lib/app-surface-server";
import { AchievementsClient } from "@/app/achievements/achievements-client";
import { AchievementSharePreview } from "@/app/achievements/achievement-share-preview";
import { PageShell } from "@/components/premium";
import { UntitledPageHeader } from "@/components/untitled-ui/headers";
import { getDashboardFeedPreview } from "@/lib/social";
import { getAchievementPageData } from "@/lib/achievements/service";
import { requireCurrentUserId } from "@/lib/current-user";
import { BRAND_NAME } from "@/lib/brand";
export const dynamic = "force-dynamic";
export default async function AchievementsPage({
  searchParams,
}: {
  searchParams: Promise<{ achievement?: string | string[] }>;
}) {
  const [params, data, userId, feed, surface] = await Promise.all([
    searchParams,
    getAchievementPageData(),
    requireCurrentUserId(),
    getDashboardFeedPreview(12),
    getRequestAppSurface(),
  ]);
  const value = Array.isArray(params.achievement) ? params.achievement[0] : params.achievement;
  const focus = value?.trim().slice(0, 140) ?? "";
  const item = feed.find(
    (item) =>
      item.userId === userId &&
      (item.itemType === "achievement_unlock" || item.itemType === "level_up"),
  );
  return (
    <PageShell>
      <div className="grid min-w-0 gap-5" data-achievements-workspace>
        <UntitledPageHeader
          mobileArtwork="locker"
          title="Achievements"
          description={`${data.unlockedCount} of ${data.totalCount} unlocked · Level ${data.level.level}`}
        />
        <nav
          aria-label="Achievement shortcuts"
          className="grid grid-cols-3 gap-2 lg:hidden [&>a]:flex [&>a]:min-h-14 [&>a]:flex-col [&>a]:items-center [&>a]:justify-center [&>a]:gap-1 [&>a]:rounded-2xl [&>a]:border [&>a]:bg-card [&>a]:text-[13px] [&>a]:font-medium [&_svg]:size-[18px] [&_svg]:text-primary"
        >
          <a href="#award-catalogue">
            <Award aria-hidden />
            Catalogue
          </a>
          <a href="#award-calendar">
            <CalendarDays aria-hidden />
            Calendar
          </a>
          <a href="#award-ledger">
            <History aria-hidden />
            XP log
          </a>
        </nav>
        <AchievementsClient
          key={focus || "achievement-hub"}
          data={data}
          focusAchievementId={focus || null}
          presentation="workbench"
          compactCatalogue={surface === "companion"}
        />
        <AchievementSharePreview
          item={
            item
              ? {
                  id: item.id,
                  title: item.headline,
                  metricLabel: item.metricLabel ?? BRAND_NAME,
                  metricValue: item.metricValue ?? item.verificationLabel,
                  context: item.context ?? item.verificationLabel,
                  footer: `${item.verificationLabel} · @${item.profile.username}`,
                  visibility: item.visibility,
                }
              : null
          }
        />
      </div>
    </PageShell>
  );
}
