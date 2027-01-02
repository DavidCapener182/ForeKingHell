import { PageShell } from "@/components/premium";
import { Skeleton } from "@/components/ui/skeleton";
import styles from "@/app/dashboard/dashboard.module.css";
import spotlight from "@/app/dashboard/spotlight.module.css";

export default function DashboardLoading() {
  return (
    <PageShell>
      <div role="status" aria-live="polite" aria-busy="true" className={styles.dashboard}>
        <span className="sr-only">Loading your dashboard and next actions.</span>
        <Skeleton className="h-9 w-44" />
        <Skeleton className="h-8 w-full max-w-2xl" />
        <div aria-hidden className={styles.metrics}>
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index}>
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-8 w-1/3" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          ))}
        </div>
        <div aria-hidden className={spotlight.pair}>
          <Skeleton className="min-h-44 rounded-2xl" />
          <div className={styles.panel}>
            <Skeleton className="mb-6 h-7 w-1/2" />
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="my-4 h-6" />
            ))}
          </div>
        </div>
        <Skeleton className="h-60 rounded-2xl" />
      </div>
    </PageShell>
  );
}
