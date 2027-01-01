"use client";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { ResponsiveDetailPanel } from "@/components/app/responsive-detail-panel";
import { Button } from "@/components/ui/button";
export type BoardCard = {
  id: string;
  title: string;
  result: string;
  href: string;
  personal?: boolean;
  fields: Array<[string, string]>;
};
export function LeaderboardDetailCards({ rows, empty }: { rows: BoardCard[]; empty: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const row = rows.find((item) => item.id === selected);
  return (
    <>
      <div className="divide-y">
        {rows.length ? (
          rows.map((item) => (
            <article key={item.id} className={item.personal ? "bg-primary/5" : undefined}>
              <button
                type="button"
                className="grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-lg px-2 py-3 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`View details for ${item.title}`}
                onClick={() => setSelected(item.id)}
              >
                <span className="break-words font-semibold">
                  {item.title}
                  {item.personal ? " · You" : ""}
                </span>
                <span className="max-w-28 break-words text-right font-semibold tabular-nums">
                  {item.result}
                </span>
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </article>
          ))
        ) : (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            {empty}
          </p>
        )}
      </div>
      <ResponsiveDetailPanel
        open={!!row}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={row?.title ?? "Standing details"}
        description="Full result and evidence context for this standing."
      >
        {row ? (
          <div className="grid gap-4 pb-4">
            <p className="text-xl font-semibold">{row.result}</p>
            <dl className="grid gap-3">
              {row.fields.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="break-words font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <Button asChild>
              <Link href={row.href}>Open full record</Link>
            </Button>
          </div>
        ) : null}
      </ResponsiveDetailPanel>
    </>
  );
}
