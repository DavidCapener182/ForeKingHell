import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type OperationalStatus = "failure" | "queue" | "recorded-none" | "unverified";

export type OperationalStatusItem = {
  label: string;
  value: string;
  detail: string;
  status: OperationalStatus;
  href?: string;
};

export function OperationalStatusStrip({ items }: { items: OperationalStatusItem[] }) {
  return (
    <div className="grid overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-5">
      {items.map((item) => (
        <div
          key={item.label}
          className="relative flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-border px-3 py-3 last:border-b-0 max-lg:has-[a]:pr-9 focus-within:bg-muted lg:block lg:border-b-0 lg:border-r lg:last:border-r-0"
        >
          <p className="break-words text-sm font-semibold lg:text-xs lg:uppercase lg:tracking-wide lg:text-muted-foreground">
            {item.label}
          </p>
          <div className="lg:mt-2">
            <OperationalBadge status={item.status}>{item.value}</OperationalBadge>
          </div>
          <p className="w-full text-[13px] leading-4 text-muted-foreground lg:mt-2">
            {item.detail}
          </p>
          {item.href ? (
            <Link
              href={item.href}
              prefetch={false}
              className="inline-flex min-h-11 items-center text-sm underline max-lg:absolute max-lg:inset-0 max-lg:justify-end max-lg:pr-2 lg:mt-2"
            >
              <span className="max-lg:sr-only">Review {item.label.toLowerCase()}</span>
              <ChevronRight className="size-4 text-muted-foreground lg:hidden" aria-hidden />
            </Link>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function OperationsPanel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-background">
      <header className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description ? (
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
        ) : null}
      </header>
      {children}
    </section>
  );
}

export function OperationalBadge({
  status,
  children,
}: {
  status: OperationalStatus;
  children: ReactNode;
}) {
  return (
    <Badge
      variant={status === "failure" ? "destructive" : status === "queue" ? "secondary" : "outline"}
      className={cn(
        "rounded-md font-medium",
        status === "unverified" && "border-dashed text-muted-foreground",
      )}
    >
      {children}
    </Badge>
  );
}
