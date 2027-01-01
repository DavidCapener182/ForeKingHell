"use client";

import { useEffect, useState } from "react";

// The group rivalry snapshots are a different population. Compare only the
// viewer's position on this exact XP board, for the lifetime of this tab.
export function VisitRank({ board, rank }: { board: string; rank: number }) {
  const [initial, setInitial] = useState<number | null>(null);
  useEffect(() => {
    const key = "lmwt:rank:" + board;
    try {
      const saved = Number(window.sessionStorage.getItem(key));
      const first = Number.isSafeInteger(saved) && saved > 0 ? saved : rank;
      if (first !== saved) window.sessionStorage.setItem(key, String(rank));
      const frame = requestAnimationFrame(() => setInitial(first));
      return () => cancelAnimationFrame(frame);
    } catch {
      // Storage can be disabled. Never assume a previous position.
    }
  }, [board, rank]);
  if (initial === null || initial === rank) return null;
  return (
    <span className="block text-xs font-medium">
      {initial > rank ? "Up" : "Down"} {Math.abs(initial - rank)} from #{initial} since opening this
      board in this tab
    </span>
  );
}
