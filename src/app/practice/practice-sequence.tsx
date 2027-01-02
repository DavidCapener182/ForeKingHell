import type { PracticeBlock } from "@/lib/practice-planner";
import { blockVolume, clubLabel } from "./practice-mobile-format";
import styles from "./practice-sequence.module.css";

const stage: Record<PracticeBlock["type"], string> = {
  warmup: "Warm-up",
  warmup_round: "Warm-up",
  baseline: "Baseline",
  technical: "Technique",
  scoring: "Scoring",
  speed: "Speed",
  putting: "Putting",
  short_game: "Short game",
  random: "Transfer",
  test: "Test",
};

export function PracticeSequence({
  blocks,
  selectedId,
  onSelect,
  onEdit,
  disabled,
}: {
  blocks: PracticeBlock[];
  selectedId: string | undefined;
  onSelect: (index: number) => void;
  onEdit?: () => void;
  disabled: boolean;
}) {
  const index = Math.max(
    0,
    blocks.findIndex((block) => block.id === selectedId),
  );
  const selected = blocks[index];
  if (!selected) return null;
  const next = blocks[index + 1];
  const byTime = blocks.some((block) => block.ballCount === null);
  const weights = blocks.map((block) =>
    Math.max(1, byTime ? block.timeMinutes : (block.ballCount ?? 1)),
  );
  const warmup = selected.type === "warmup" || selected.type === "warmup_round";
  return (
    <section aria-label="Session plan" data-practice-sequence className={styles.plan}>
      <div className={styles.strip} role="group" aria-label="Preview a practice block">
        {blocks.map((block, i) => (
          <button
            key={block.id}
            type="button"
            aria-label={[
              `Block ${i + 1} ${stage[block.type]} ${blockVolume(block)}`,
              block.title === stage[block.type] ? null : block.title,
              clubLabel(block),
            ]
              .filter(Boolean)
              .join(", ")}
            disabled={disabled}
            aria-pressed={index === i}
            onClick={() => onSelect(i)}
            style={{ flexGrow: weights[i] }}
          >
            <b>{i + 1}</b> <span>{stage[block.type]}</span> <small>{blockVolume(block)}</small>
          </button>
        ))}
      </div>
      <div className={styles.overview} aria-live="polite" aria-atomic="true">
        <div className={styles.focus}>
          <p className={styles.stage}>
            {index === 0 ? "First block" : "Block " + (index + 1)} · {clubLabel(selected)}
          </p>
          <p className={styles.task}>
            {warmup ? "Warm-up" : selected.title} · {blockVolume(selected)}
          </p>
          {onEdit && <p className={styles.drill}>{selected.drill}</p>}
        </div>
        <div className={styles.target}>
          <p>
            <strong>Target</strong> · {selected.successTarget}
          </p>
          {next && (
            <p className={styles.next}>
              Next · {clubLabel(next)} · {blockVolume(next)}
            </p>
          )}
          {onEdit && (
            <button disabled={disabled} type="button" onClick={onEdit}>
              Edit selected block
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
