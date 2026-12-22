import Link from "next/link";
import type { ReactNode } from "react";
import { TourWordmark } from "./tour-wordmark";
import styles from "./public-document.module.css";

export function PublicDocument({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className={styles.document}>
      <nav
        aria-label="Public page navigation"
        className="flex flex-wrap items-center gap-x-5 gap-y-1 pb-4 text-sm font-semibold"
      >
        <Link href="/" className={styles.brand}>
          <TourWordmark />
        </Link>
        <Link href="/privacy" className="inline-flex min-h-11 min-w-11 items-center">
          Privacy
        </Link>
        <Link href="/terms" className="inline-flex min-h-11 min-w-11 items-center">
          Terms
        </Link>
        <Link href="/cookies" className="inline-flex min-h-11 min-w-11 items-center">
          Cookies
        </Link>
      </nav>
      <header className={styles.banner}>
        <h1 className="min-w-0 break-words [font-family:var(--font-display-source)] text-[clamp(2.5rem,11vw,3rem)] font-bold uppercase leading-[.95] sm:text-6xl lg:text-7xl">
          {title}
        </h1>
        <p className="text-base leading-7 lg:text-lg">{description}</p>
      </header>
      <div className="grid items-start gap-4 md:grid-cols-2 [&>section]:bg-white [&>section]:rounded-xl [&>section]:border [&>section]:border-[#092619]/20 [&>section]:p-6 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_p]:text-base [&_p]:leading-7 [&_a]:underline [&_a]:underline-offset-4">
        {children}
      </div>
      <footer className="mt-6 flex flex-wrap gap-6 border-t border-[#092619]/20 pt-6 text-sm font-semibold">
        <Link href="/" className="inline-flex min-h-11 min-w-11 items-center">
          Back to home
        </Link>
        <Link href="/login" className="inline-flex min-h-11 min-w-11 items-center">
          Sign in or join
        </Link>
      </footer>
    </main>
  );
}
