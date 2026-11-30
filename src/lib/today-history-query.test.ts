import { drizzle } from "drizzle-orm/postgres-js";
import { describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { buildPreviousPracticeRowsQuery } from "@/lib/today-session-data";

describe("Today historical shots SQL", () => {
  it.each(["legacy", "progress"] as const)(
    "projects shot-level and session-level context under distinct names (%s)",
    (usage) => {
      const db = drizzle.mock({ schema });
      const { sql, params } = buildPreviousPracticeRowsQuery(
        db,
        "23000000-0000-0000-0000-000000000001",
        new Date("2026-11-30T00:00:00Z"),
        ["driver"],
        usage,
      ).toSQL();
      const outer = sql.split(" from (select ")[0]!;
      expect(outer.match(/"play_context"/g)).toHaveLength(1);
      expect(outer.match(/"shot_play_context"/g)).toHaveLength(1);
      expect(sql).toContain('"fkh_shots"."play_context" as "shot_play_context"');
      expect(sql).toContain('"fkh_sessions"."play_context"');
      expect(params).toContain(usage === "progress" ? 300 : 50);
    },
  );
});
