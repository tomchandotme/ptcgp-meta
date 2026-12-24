import type { ChampionSampleMeta, ParsedMetaRow } from "@/utils/crawler";
import { formatNumber } from "@/utils/utils";

interface MetaSummaryStripProps {
  rows: readonly ParsedMetaRow[];
  championSample?: ChampionSampleMeta;
  combine: boolean;
}

function formatDateRange(from?: string, to?: string): string | undefined {
  if (!from || !to) return undefined;
  const fmt = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const start = new Date(from);
  const end = new Date(to);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return undefined;
  }
  const s = fmt.format(start);
  const e = fmt.format(end);
  return s === e ? s : `${s} – ${e}`;
}

export function MetaSummaryStrip({
  rows,
  championSample,
  combine,
}: MetaSummaryStripProps) {
  if (rows.length === 0) return null;

  const byShare = [...rows].toSorted(
    (a, b) => (b.sharePercent ?? 0) - (a.sharePercent ?? 0),
  );
  const topDeck = byShare[0];
  const topFiveShare = byShare
    .slice(0, 5)
    .reduce((sum, row) => sum + (row.sharePercent ?? 0), 0);

  const reliableCandidates = rows.filter(
    (row) => (row.total ?? 0) >= 80 && row.wilsonLowerPercent != null,
  );
  const bestSafe = (reliableCandidates.length > 0 ? reliableCandidates : rows)
    .filter((row) => row.wilsonLowerPercent != null)
    .toSorted(
      (a, b) => (b.wilsonLowerPercent ?? 0) - (a.wilsonLowerPercent ?? 0),
    )[0];

  const sampleRange = formatDateRange(
    championSample?.fromDate,
    championSample?.toDate,
  );

  return (
    <section
      aria-label="Meta snapshot highlights"
      className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      <div className="rounded-lg border bg-card p-3.5">
        <p className="font-mono text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
          Most played {combine ? "archetype" : "deck"}
        </p>
        <p className="mt-1.5 truncate font-display text-lg leading-tight font-semibold tracking-tight text-foreground">
          {topDeck?.deck ?? "-"}
        </p>
        <p className="mt-1 font-mono text-xs text-muted-foreground tabular-nums">
          {topDeck?.sharePercent != null
            ? `${topDeck.sharePercent.toFixed(1)}% share`
            : "-"}
          {topDeck?.count != null
            ? ` · ${formatNumber(topDeck.count)} lists`
            : ""}
        </p>
      </div>

      <div className="rounded-lg border bg-card p-3.5">
        <p className="font-mono text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
          Highest 95% WR floor
        </p>
        <p className="mt-1.5 truncate font-display text-lg leading-tight font-semibold tracking-tight text-foreground">
          {bestSafe?.deck ?? "-"}
        </p>
        <p className="mt-1 font-mono text-xs text-muted-foreground tabular-nums">
          {bestSafe?.wilsonLowerPercent != null
            ? `≥${bestSafe.wilsonLowerPercent.toFixed(1)}% floor`
            : "-"}
          {bestSafe?.winPercent != null
            ? ` (${bestSafe.winPercent.toFixed(1)}% raw)`
            : ""}
        </p>
      </div>

      <div className="rounded-lg border bg-card p-3.5">
        <p className="font-mono text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
          Top-5 concentration
        </p>
        <p className="mt-1.5 font-display text-2xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
          {topFiveShare.toFixed(1)}%
        </p>
        <p className="mt-1 font-mono text-xs text-muted-foreground tabular-nums">
          {formatNumber(rows.length)} {combine ? "archetypes" : "variants"}{" "}
          tracked
        </p>
      </div>

      <div className="rounded-lg border bg-card p-3.5">
        <p className="font-mono text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
          Finish sample
        </p>
        <p className="mt-1.5 font-display text-2xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
          {championSample && championSample.tournaments > 0
            ? `${championSample.tournaments} events`
            : "Current only"}
        </p>
        <p className="mt-1 truncate font-mono text-xs text-muted-foreground tabular-nums">
          {championSample && championSample.tournaments > 0
            ? `${championSample.minPlayers}+ players${sampleRange ? ` · ${sampleRange}` : ""}`
            : "Title/Top-4 rates apply to active Standard"}
        </p>
      </div>
    </section>
  );
}
