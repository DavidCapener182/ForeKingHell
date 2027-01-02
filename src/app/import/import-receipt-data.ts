import { formatCompanionClubType } from "@/lib/club-format";
import type { ParsedRapsodoShot } from "@/lib/rapsodo/parser";
import type { ParsedImportFile } from "./use-import-files";

export function clubNeedsConfirmation(shot: {
  clubType?: string;
  clubIdentityProvenance?: string;
}) {
  return (
    shot.clubType === "unknown" ||
    shot.clubType === "other" ||
    shot.clubIdentityProvenance === "unknown" ||
    shot.clubIdentityProvenance === "inferred"
  );
}

type Check = (
  file: ParsedImportFile,
  shot: ParsedRapsodoShot,
) => {
  club?: string;
  needsMapping?: boolean;
};

export function importReceiptData(files: ParsedImportFile[], check: Check = () => ({})) {
  const clubs = new Set<string>();
  const skipped: { fileName: string; rows: number[] }[] = [];
  let ready = 0;
  let review = 0;
  let unresolved = 0;
  for (const file of files) {
    const parsedRows = new Set<number>();
    for (const shot of file.parsed.shots) {
      parsedRows.add(shot.rowNumber);
      const { club, needsMapping } = check(file, shot);
      const needsClub = !club && clubNeedsConfirmation(shot);
      if (needsClub) unresolved++;
      else clubs.add(formatCompanionClubType(club || shot.clubType));
      const hasWarnings = shot.warnings.some(
        (warning) => !club || warning !== "Club type was missing or could not be normalised.",
      );
      if (needsMapping || needsClub || hasWarnings) review++;
      else ready++;
    }
    const rows = file.parsed.rawRows
      .filter(
        (row) =>
          (row.rowType === "unknown" || row.rowType === "shot") && !parsedRows.has(row.rowNumber),
      )
      .map((row) => row.rowNumber);
    if (rows.length) {
      skipped.push({ fileName: file.fileName, rows });
      review += rows.length;
    }
  }
  return {
    names: files.map((file) => file.fileName),
    clubs: [...clubs],
    ready,
    review,
    skipped,
    unresolved,
  };
}
