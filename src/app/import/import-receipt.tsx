import { ArrowDown, FileSpreadsheet, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { importReceiptData } from "./import-receipt-data";

export function ImportReceipt({
  data,
  sample = false,
  next,
}: {
  data: ReturnType<typeof importReceiptData>;
  sample?: boolean;
  next?: { href: string; label: string };
}) {
  const { names, clubs, ready, review, skipped, unresolved } = data;
  return (
    <section
      className="grid min-w-0 gap-3 rounded-xl border border-border bg-card p-4 text-left sm:p-5"
      aria-label="CSV preview"
      data-import-receipt
    >
      <div className="flex min-w-0 items-start gap-3">
        <FileSpreadsheet className="mt-1 size-6 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground">
            {sample ? "Sample · Preview only" : "Preview · Not saved"}
          </p>
          <h3 className="mt-0.5 text-lg font-semibold leading-snug [overflow-wrap:anywhere]">
            {names[0]}
            {names.length > 1 ? (
              <span className="ml-1 text-sm font-medium text-muted-foreground">
                + {names.length - 1} more
              </span>
            ) : null}
          </h3>
        </div>
      </div>
      <div className="min-w-0 border-y border-border py-3" aria-live="polite" aria-atomic>
        <dl className="grid grid-cols-2 divide-x divide-border tabular-nums">
          <div className="grid content-start gap-1 pr-2">
            <dt className="text-xs font-medium text-muted-foreground">Shots ready</dt>
            <dd className="text-3xl font-semibold text-primary" data-shots-ready>
              {ready.toLocaleString("en-GB")}
            </dd>
          </div>
          <div className="grid content-start gap-1 pl-4">
            <dt className="text-xs font-medium text-muted-foreground">Rows to check</dt>
            <dd className="flex items-center gap-2 text-3xl font-semibold" data-rows-to-check>
              {review.toLocaleString("en-GB")}
              {review > 0 ? (
                <TriangleAlert
                  aria-hidden
                  className="size-5 text-[var(--status-warning-foreground)]"
                />
              ) : null}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-sm leading-5 [overflow-wrap:anywhere]">
          <span className="mr-2 font-medium text-muted-foreground">Clubs</span>
          {clubs.join(" · ") || (unresolved ? "Awaiting confirmation" : "None detected")}
          {unresolved && clubs.length ? " · Unconfirmed" : null}
        </p>
      </div>
      {skipped.map(({ fileName, rows }, index) => (
        <p key={index} className="text-sm [overflow-wrap:anywhere]">
          {names.length > 1 ? fileName + " · " : ""}
          {rows.length === 1 ? "Row" : "Rows"} {rows.slice(0, 8).join(", ")}
          {rows.length > 8 ? " and " + (rows.length - 8) + " more" : ""}{" "}
          {rows.length === 1 ? "was" : "were"} skipped. Check the source CSV before saving.
        </p>
      ))}
      {next ? (
        <Button asChild className="min-h-11 w-full whitespace-normal sm:w-fit">
          <a href={next.href}>
            {next.label}
            <ArrowDown className="size-4" aria-hidden />
          </a>
        </Button>
      ) : null}
    </section>
  );
}
