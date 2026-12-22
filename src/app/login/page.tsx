import { redirect } from "next/navigation";
import { getImageProps } from "next/image";
import Link from "next/link";
import { LockKeyhole, ShieldCheck } from "lucide-react";

import { LoginForm } from "@/app/login/login-form";
import { TourWordmark } from "@/components/marketing/tour-wordmark";
import styles from "./login.module.css";
import { PageShell } from "@/components/premium";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { BRAND_NAME } from "@/lib/brand";
import { getOptionalCurrentUserId } from "@/lib/current-user";
import { safeNextPath } from "@/lib/safe-next-path";

const { props: welcomeArt } = getImageProps({
  src: "/assets/landing/promise-walk.avif",
  alt: "",
  width: 1672,
  height: 941,
  sizes: "100vw",
  loading: "eager",
  fetchPriority: "high",
});
const { props: desktopArt } = getImageProps({
  src: "/assets/landing/final-green-desktop.avif",
  alt: "",
  width: 1825,
  height: 862,
  sizes: "100vw",
});

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const [userId, params] = await Promise.all([getOptionalCurrentUserId(), searchParams]);
  const next = safeNextPath(first(params.next));
  const joining =
    first(params.mode) === "join" &&
    !first(params.reason) &&
    !first(params.error) &&
    !first(params.accountDeleted);

  if (userId && first(params.reason) !== "reauth_required") {
    redirect(next ?? "/dashboard");
  }

  return (
    <PageShell
      size="full"
      className="ios-public-auth relative isolate overflow-hidden bg-[var(--ios-background)] px-0 py-0 pb-0 font-[-apple-system,BlinkMacSystemFont,'SF_Pro_Text','Helvetica_Neue',Arial,sans-serif] text-[var(--ios-label)] sm:px-0 sm:pb-0 sm:pt-0 lg:bg-[#07110B] lg:px-0 lg:font-[var(--font-ui-source)] lg:text-white"
      contentClassName="relative min-h-[100svh] w-full !max-w-none gap-0 overflow-hidden lg:min-h-screen lg:w-screen"
    >
      <div className="grid min-h-[100svh] w-full min-w-0 content-start gap-5 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:px-8 lg:min-h-screen lg:grid-cols-[minmax(0,1fr)_460px] lg:content-normal lg:items-center lg:gap-10 lg:px-[5vw] lg:py-6">
        <header className={styles.intro}>
          <Link href="/" className={styles.brand} aria-label={`${BRAND_NAME} home`}>
            <TourWordmark />
          </Link>
          <div className="hidden lg:block">
            <p className={styles.headline}>
              Your game.
              <br />
              <span>In focus.</span>
            </p>
            <p className="mt-5 max-w-sm text-lg leading-relaxed text-white/90">
              Track your rounds, compare your clubs and plan your next range session.
            </p>
          </div>
          <Link
            href="/privacy"
            aria-label="Read the data notice"
            className={`${styles.notice} min-h-11`}
          >
            <LockKeyhole size={15} aria-hidden /> Data notice
          </Link>
        </header>

        <section
          className={`${styles.panel} min-w-0 rounded-3xl bg-[var(--ios-grouped-surface)] p-5 text-[var(--ios-label)] sm:p-7 lg:bg-white lg:text-slate-950 lg:shadow-2xl`}
          aria-label="Sign in options"
        >
          <div className={`${styles.welcome} mb-5`}>
            <picture className={styles.welcomePhoto}>
              <source
                media="(min-width: 1024px)"
                srcSet={desktopArt.srcSet ?? desktopArt.src}
                sizes={desktopArt.sizes}
              />
              <img {...welcomeArt} alt="" />
            </picture>
            <h1 className="text-[2.125rem] font-bold leading-tight tracking-[-0.035em]">
              {joining ? "Join the beta" : "Sign in or join"}
            </h1>
            <p className="mt-2 text-[17px] leading-snug text-[var(--ios-secondary-label)] lg:text-[15px] lg:text-slate-600">
              {joining
                ? "Create your golf profile with a secure email link or Google."
                : "Pick up where you left off."}
            </p>
          </div>
          {first(params.reason) === "session_expired" ? (
            <Alert className="mb-4">
              <LockKeyhole className="size-4" />
              <AlertTitle>Your session expired</AlertTitle>
              <AlertDescription>
                Sign in again to continue. The page you were opening has been preserved.
              </AlertDescription>
            </Alert>
          ) : null}
          {first(params.reason) === "reauth_required" ? (
            <Alert className="mb-4">
              <ShieldCheck className="size-4" />
              <AlertTitle>Confirm it is you</AlertTitle>
              <AlertDescription>
                Sign in again before permanently deleting this account.
              </AlertDescription>
            </Alert>
          ) : null}
          {first(params.accountDeleted) ? (
            <Alert className="mb-4">
              <ShieldCheck className="size-4" />
              <AlertTitle>Account deletion return</AlertTitle>
              <AlertDescription>
                Returned receipt reference: {first(params.receipt) || "not supplied"}. This return
                link alone does not confirm deletion. Keep a confirmed receipt if you need to
                contact support.
              </AlertDescription>
            </Alert>
          ) : null}
          {next && next !== "/welcome" ? (
            <p className="mb-4 break-all text-sm text-muted-foreground">
              After sign-in, continue to <code>{next}</code>.
            </p>
          ) : null}
          <LoginForm
            key={joining ? "join" : "login"}
            joining={joining}
            error={first(params.error) || null}
            next={next}
          />
          <div className="mt-4 flex items-center gap-2 border-t border-[var(--ios-separator)] pt-4 text-xs leading-5 text-[var(--ios-secondary-label)] lg:border-slate-200 lg:text-slate-600">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--ios-fill)] text-[var(--ios-tint)] lg:bg-[#0B7A3B] lg:text-white">
              <ShieldCheck size={15} aria-hidden />
            </span>
            Your shot data stays scoped to your account.
          </div>
        </section>
      </div>
    </PageShell>
  );
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}
