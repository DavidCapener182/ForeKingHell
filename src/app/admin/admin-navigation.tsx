"use client";
import { ChevronRight, LayoutGrid, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ResponsiveDetailPanel } from "@/components/app/responsive-detail-panel";
import { useClientReady } from "@/hooks/use-client-ready";
const links = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/system-checks", label: "System checks" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/billing", label: "Billing" },
  { href: "/admin/moderation", label: "Moderation" },
  { href: "/admin/challenges", label: "Challenges" },
];
export function AdminNavigation({ active }: { active: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ready = useClientReady();
  const current = links.find((link) => link.href === active)?.label ?? "Administration";
  return (
    <nav aria-label="Admin sections" className="grid gap-3 rounded-2xl border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <ShieldCheck
            className="hidden size-6 shrink-0 text-primary min-[360px]:block"
            aria-hidden
          />
          <p className="grid min-w-0 break-words text-base font-semibold leading-tight gap-0.5">
            <span className="text-xs text-muted-foreground font-medium">Administrator</span>
            {current}
          </p>
        </div>
        <Button
          variant="outline"
          disabled={!ready}
          onClick={() => {
            setQuery("");
            setOpen(true);
          }}
          className="min-h-11 shrink-0"
          aria-label="All admin sections"
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <LayoutGrid aria-hidden />
          <span className="hidden sm:inline">All admin sections</span>
          <span className="sm:hidden">Sections</span>
        </Button>
      </div>
      <details className="hidden lg:block">
        <summary className="min-h-11 cursor-pointer py-3 text-sm">Section shortcuts</summary>
        <div className="flex flex-wrap gap-2">
          {links.map((link) => (
            <Button key={link.href} asChild variant={link.href === active ? "default" : "outline"}>
              <Link
                href={link.href}
                prefetch={false}
                aria-current={link.href === active ? "page" : undefined}
              >
                {link.label}
              </Link>
            </Button>
          ))}
        </div>
      </details>
      <ResponsiveDetailPanel
        open={open}
        onOpenChange={setOpen}
        title="All admin sections"
        description="Protected operational tasks. Your player navigation remains separate."
      >
        <div className="grid gap-3">
          <label className="grid gap-1 text-sm">
            Search admin sections
            <Input
              inputMode="search"
              enterKeyHint="search"
              className="min-h-11 text-base"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {links
            .filter((link) => link.label.toLowerCase().includes(query.toLowerCase()))
            .map((link) => (
              <Button
                key={link.href}
                asChild
                variant="outline"
                className="min-h-12 justify-between aria-[current=page]:bg-muted aria-[current=page]:text-primary"
              >
                <Link
                  href={link.href}
                  prefetch={false}
                  aria-current={link.href === active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  {link.label} <ChevronRight aria-hidden />
                </Link>
              </Button>
            ))}
          {!links.some((link) => link.label.toLowerCase().includes(query.toLowerCase())) ? (
            <p role="status">No admin sections match.</p>
          ) : null}
        </div>
      </ResponsiveDetailPanel>
    </nav>
  );
}
