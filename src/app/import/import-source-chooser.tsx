"use client";
import { useImportAllowance } from "./import-allowance-panel";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Cloud, FileUp, FlaskConical, PenLine } from "lucide-react";
import { UntitledRadioCards } from "@/components/untitled-ui/radio-cards";
import { Button } from "@/components/ui/button";

export function ImportSourceChooser({
  connected,
  initialSource = "csv",
  companion = false,
  children,
}: {
  connected: boolean;
  initialSource?: string;
  companion?: boolean;
  children?: ReactNode;
}) {
  const [source, setSource] = useState(initialSource);
  const allowance = useImportAllowance();
  const uploadBlocked = source === "csv" && allowance.state?.allowed === false;
  const showWorkspace = !companion && Boolean(children) && source === initialSource;
  const query = useSearchParams();
  const next = new URLSearchParams(query.toString());
  next.set("source", source);
  const href =
    source === "rapsodo"
      ? `/rapsodo${query.get("practicePlanId") ? `?practicePlanId=${encodeURIComponent(query.get("practicePlanId")!)}` : ""}`
      : `/import?${next.toString()}#csv-import`;
  return (
    <section className="grid min-w-0 gap-3" data-import-source-card>
      <UntitledRadioCards
        label="Choose your source"
        value={source}
        onValueChange={setSource}
        options={[
          {
            value: "rapsodo",
            title: "Rapsodo R-Cloud",
            badge: connected ? "Connected" : "Connect",
            description: connected
              ? "Check R-Cloud for measured sessions to import."
              : "Connect and choose a measured session.",
            icon: <Cloud size={18} />,
          },
          {
            value: "csv",
            title: "Upload CSV",
            badge: "Measured data",
            description: "Check your files, units and measured shots.",
            icon: <FileUp size={18} />,
          },
          {
            value: "sample",
            title: "Try sample data",
            badge: "Preview only",
            description: "Preview five demo shots without saving.",
            icon: <FlaskConical size={18} />,
          },
        ]}
      />
      <div className="grid min-w-0 grid-cols-1 items-center gap-1 sm:flex sm:flex-wrap sm:gap-3">
        {!showWorkspace && (
          <Button asChild={!uploadBlocked} disabled={uploadBlocked} className="min-h-11">
            {uploadBlocked ? (
              <span>Choose CSV files</span>
            ) : (
              <Link href={href} prefetch={false}>
                {source === "rapsodo"
                  ? "Continue to R-Cloud"
                  : source === "sample"
                    ? "Preview sample"
                    : "Choose CSV files"}
              </Link>
            )}
          </Button>
        )}
        <Button asChild variant="ghost" className="min-h-11">
          <Link href="/rounds/new">
            <PenLine size={16} aria-hidden />
            Add manual round
          </Link>
        </Button>
      </div>
      {children ? <div hidden={!showWorkspace}>{children}</div> : null}
    </section>
  );
}
