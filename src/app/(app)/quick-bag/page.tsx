import { QuickBagClient } from "@/app/quick-bag/quick-bag-client";
import { MobileQuickBag } from "@/app/quick-bag/mobile-quick-bag";
import { PageHeader, PageShell } from "@/components/premium";
import { getMobileQuickBag } from "@/lib/mobile-quick-bag-data";
import { getCurrentUserPreferences, requireCurrentUserId } from "@/lib/current-user";
export const dynamic = "force-dynamic";
export default async function QuickBagPage() {
  const [clubs, userId, preferences] = await Promise.all([
    getMobileQuickBag(),
    requireCurrentUserId(),
    getCurrentUserPreferences(),
  ]);
  return (
    <PageShell>
      <section className="grid min-w-0 gap-3 sm:gap-5" data-quick-bag>
        <QuickBagClient
          heading={
            <PageHeader
              title="Quick Bag"
              description={
                <span className="hidden lg:block">
                  Find the closest measured carry range among {clubs.length}{" "}
                  {clubs.length === 1 ? "club" : "clubs"}.
                </span>
              }
            />
          }
          clubs={clubs}
          accountId={userId}
          preferredUnits={preferences.preferredUnits}
        />
        <details className="rounded-xl border bg-card p-4">
          <summary className="min-h-11 cursor-pointer font-semibold">
            Saved bag reference · carry and total
          </summary>
          <MobileQuickBag clubs={clubs} accountId={userId} />
        </details>
      </section>
    </PageShell>
  );
}
