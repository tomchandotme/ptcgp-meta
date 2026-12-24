"use client";

import Image from "next/image";
import { ColumnDef } from "@tanstack/react-table";
import { SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { type ChampionSampleMeta, type ParsedMetaRow } from "@/utils/crawler";
import { getDeckRoleMeta, hasChampRate } from "@/utils/deckStats";
import { cn, formatNumber, getWinRateTier, parseDeckName } from "@/utils/utils";
import { SortableHeader } from "./SortableHeader";

function DeckInsight({ row }: { row: ParsedMetaRow }) {
  const role = row.role ? getDeckRoleMeta(row.role) : undefined;
  const champBits: string[] = [];
  if ((row.titles ?? 0) > 0) {
    champBits.push(`${row.titles} ${row.titles === 1 ? "title" : "titles"}`);
  } else if (
    hasChampRate(row) &&
    row.topFourPercent != null &&
    row.topFourPercent >= 8
  ) {
    champBits.push(`${row.topFourPercent.toFixed(1)}% top 4`);
  }

  if (!role && champBits.length === 0) return null;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {role ? (
        <span
          className={cn(
            "rounded-full border px-1.5 py-px text-[10px] font-semibold tracking-wide uppercase",
            role.chipClass,
          )}
        >
          {role.label}
        </span>
      ) : null}
      {champBits.map((bit) => (
        <span
          key={bit}
          className="font-mono text-[10px] text-muted-foreground tabular-nums"
        >
          {bit}
        </span>
      ))}
    </div>
  );
}

export interface RecordLanes {
  wins: number;
  losses: number;
  ties: number;
}

const DEFAULT_RECORD_LANES: RecordLanes = { wins: 5, losses: 5, ties: 3 };

function figureCh(value: number | undefined, min: number): number {
  if (value == null) return min;
  return Math.max(min, formatNumber(value).length);
}

/** Digit-lane widths so 9 and 2,153 share a box-score grid. */
export function getRecordLanes(rows: ParsedMetaRow[]): RecordLanes {
  let wins = 2;
  let losses = 2;
  let ties = 1;
  for (const row of rows) {
    wins = figureCh(row.wins, wins);
    losses = figureCh(row.losses, losses);
    ties = figureCh(row.ties, ties);
  }
  return { wins, losses, ties };
}

function RecordFigure({
  value,
  widthCh,
  muted,
}: {
  value: number;
  widthCh: number;
  muted?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block shrink-0 text-right",
        muted ? "text-muted-foreground/70" : "font-medium",
      )}
      style={{ width: `${widthCh}ch` }}
    >
      {formatNumber(value)}
    </span>
  );
}

function RecordCell({
  row,
  lanes,
}: {
  row: ParsedMetaRow;
  lanes: RecordLanes;
}) {
  const { wins, losses, total } = row;
  const ties = row.ties ?? 0;

  if (wins == null || losses == null) {
    return (
      <div className="text-center font-mono font-medium tabular-nums">
        {typeof total === "number" ? formatNumber(total) : "-"}
      </div>
    );
  }

  const matches = total ?? wins + losses + ties;

  return (
    <div
      className="mx-auto flex w-max items-baseline font-mono text-sm tabular-nums"
      title={`${formatNumber(matches)} matches/games`}
    >
      <span className="sr-only">
        {`${formatNumber(wins)} wins, ${formatNumber(losses)} losses, ${formatNumber(ties)} ties`}
      </span>
      <RecordFigure value={wins} widthCh={lanes.wins} />
      <span aria-hidden="true" className="px-px text-muted-foreground/70">
        –
      </span>
      <RecordFigure value={losses} widthCh={lanes.losses} />
      <span aria-hidden="true" className="px-px text-muted-foreground/70">
        –
      </span>
      <RecordFigure value={ties} widthCh={lanes.ties} muted />
    </div>
  );
}

function finishSortValue(row: ParsedMetaRow, rate: number | undefined): number {
  if (!hasChampRate(row) || rate == null) {
    return Number.NEGATIVE_INFINITY;
  }
  return rate;
}

function numericSortValue(value: number | undefined): number {
  return value != null && Number.isFinite(value)
    ? value
    : Number.NEGATIVE_INFINITY;
}

function FinishRateCell({
  row,
  rate,
  highlight,
  detail,
  subLabel,
}: {
  row: ParsedMetaRow;
  rate: number | undefined;
  highlight: boolean;
  detail: string;
  subLabel?: string;
}) {
  if (!hasChampRate(row) || rate == null) {
    return <div className="text-center font-mono text-muted-foreground">-</div>;
  }

  return (
    <div
      className="flex flex-col items-center font-mono whitespace-nowrap tabular-nums"
      title={detail}
    >
      <span
        className={cn(
          "text-sm font-medium",
          highlight ? "text-foil" : "text-foreground",
        )}
      >
        {rate.toFixed(1)}%
      </span>
      {subLabel ? (
        <span className="text-[10px] leading-tight text-muted-foreground">
          {subLabel}
        </span>
      ) : null}
      <span className="sr-only">{` ${detail}`}</span>
    </div>
  );
}

export function getColumns(
  maxSharePercent: number,
  championSample?: ChampionSampleMeta,
  recordLanes: RecordLanes = DEFAULT_RECORD_LANES,
  onInspectDeck?: (row: ParsedMetaRow) => void,
): ColumnDef<ParsedMetaRow>[] {
  const sampleLabel =
    championSample && championSample.tournaments > 0
      ? `the last ${championSample.tournaments} Standard events with ${championSample.minPlayers}+ players`
      : "recent large Standard events";
  const champTitle = `First-place rate in ${sampleLabel}`;
  const topFourTitle = `Top-4 rate in ${sampleLabel}`;

  return [
    {
      accessorKey: "deck",
      header: "Deck",
      cell: ({ row }) => {
        const images: string[] = (row.original.pokemonImages || []).slice(0, 2);
        const deck: string = row.original.deck;
        const deckUrl = row.original.deckUrl;
        const pokemonNames = parseDeckName(deck);

        const nameContent = pokemonNames.map((name, i) => (
          <span
            key={`${name}-${i}`}
            className={
              i === 0
                ? "font-display text-lg leading-none font-semibold tracking-tight text-foreground"
                : "text-sm leading-none font-medium text-muted-foreground"
            }
          >
            {name}
          </span>
        ));

        return (
          <div className="flex min-w-0 items-center justify-between gap-2 py-1">
            <div className="flex min-w-0 items-center gap-3">
              <div
                aria-hidden="true"
                className="flex h-14 w-16 shrink-0 items-center justify-center -space-x-3"
              >
                {images.map((src, i) => (
                  <div
                    key={`${src}-${i}`}
                    className={cn(
                      "relative size-10 overflow-hidden drop-shadow motion-safe:transition-transform motion-safe:hover:z-10 motion-safe:hover:scale-110",
                      {
                        "-mr-4 mb-4": images.length === 2 && i === 0,
                        "mt-4": images.length === 2 && i === 1,
                      },
                    )}
                  >
                    <Image
                      src={src}
                      alt=""
                      width={40}
                      height={40}
                      loading={row.index === 0 && i === 0 ? "eager" : "lazy"}
                      className="pokemon-sprite h-full w-full object-scale-down object-bottom"
                      unoptimized
                    />
                  </div>
                ))}
              </div>
              <div className="min-w-0">
                {deckUrl ? (
                  <a
                    href={deckUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col gap-0.5 rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {nameContent}
                  </a>
                ) : (
                  <div className="flex flex-col gap-0.5">{nameContent}</div>
                )}
                <DeckInsight row={row.original} />
              </div>
            </div>

            {onInspectDeck ? (
              <button
                type="button"
                aria-label={`Inspect ${deck} statistics`}
                title="Inspect deck stats & finishes"
                onClick={() => onInspectDeck(row.original)}
                className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground/60 transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <SlidersHorizontal aria-hidden="true" className="size-3.5" />
              </button>
            ) : null}
          </div>
        );
      },
    },
    {
      accessorKey: "count",
      header: ({ column }) => (
        <SortableHeader column={column} title="Count" align="center" />
      ),
      cell: ({ row }) => {
        const val = row.getValue("count");
        return (
          <div className="text-center font-mono font-medium tabular-nums">
            {typeof val === "number" ? formatNumber(val) : "-"}
          </div>
        );
      },
    },
    {
      accessorKey: "sharePercent",
      header: ({ column }) => (
        <SortableHeader column={column} title="Share" align="center" />
      ),
      cell: ({ row }) => {
        const val = Number(row.getValue("sharePercent"));
        if (!Number.isFinite(val)) {
          return (
            <div className="text-center font-mono text-muted-foreground">-</div>
          );
        }

        const barWidth =
          maxSharePercent > 0
            ? Math.min(Math.max((val / maxSharePercent) * 100, 4), 100)
            : 0;

        return (
          <div className="flex flex-col items-center gap-1.5">
            <span className="font-mono text-sm whitespace-nowrap tabular-nums">
              {val.toFixed(1)}%
            </span>
            <div
              className="h-1 w-12 overflow-hidden rounded-full bg-muted sm:w-14"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-energy"
                style={{ width: `${barWidth}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "total",
      header: ({ column }) => (
        <SortableHeader column={column} title="Record" align="center" />
      ),
      cell: ({ row }) => <RecordCell row={row.original} lanes={recordLanes} />,
    },
    {
      id: "champPercent",
      accessorFn: (row) => finishSortValue(row, row.champPercent),
      header: ({ column }) => (
        <SortableHeader column={column} title="Champ" align="center" />
      ),
      cell: ({ row }) => {
        const original = row.original;
        const titles = original.titles ?? 0;
        const titleLabel = `${formatNumber(titles)} ${titles === 1 ? "title" : "titles"}`;
        return (
          <FinishRateCell
            row={original}
            rate={original.champPercent}
            highlight={titles > 0}
            detail={`${champTitle}. ${titleLabel} from ${formatNumber(original.sampleEntries ?? 0)} sampled entries`}
          />
        );
      },
    },
    {
      id: "topFourPercent",
      accessorFn: (row) => finishSortValue(row, row.topFourPercent),
      header: ({ column }) => (
        <SortableHeader column={column} title="Top 4" align="center" />
      ),
      cell: ({ row }) => {
        const original = row.original;
        const topFours = original.topFours ?? 0;
        const indexSuffix =
          original.topFourIndex != null
            ? ` (${original.topFourIndex.toFixed(2)}× field-adjusted expectation)`
            : "";
        return (
          <FinishRateCell
            row={original}
            rate={original.topFourPercent}
            highlight={false}
            subLabel={
              original.topFourIndex != null
                ? `${original.topFourIndex.toFixed(1)}×`
                : undefined
            }
            detail={`${topFourTitle}. ${formatNumber(topFours)} top-4 finishes from ${formatNumber(original.sampleEntries ?? 0)} sampled entries${indexSuffix}`}
          />
        );
      },
    },
    {
      id: "wilsonLowerPercent",
      accessorFn: (row) => numericSortValue(row.wilsonLowerPercent),
      header: ({ column }) => (
        <SortableHeader column={column} title="Safe WR" align="center" />
      ),
      cell: ({ row }) => {
        const floor = row.original.wilsonLowerPercent;
        const upper = row.original.wilsonUpperPercent;
        if (floor == null) {
          return (
            <div className="text-center font-mono text-muted-foreground">-</div>
          );
        }
        return (
          <div
            className={cn(
              "text-center font-mono text-sm font-medium whitespace-nowrap tabular-nums",
              floor >= 50
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-foreground",
            )}
            title={
              upper != null
                ? `95% Wilson confidence interval: ${floor.toFixed(1)}% – ${upper.toFixed(1)}%`
                : `95% Wilson lower bound: ${floor.toFixed(1)}%`
            }
          >
            {floor.toFixed(1)}%+
          </div>
        );
      },
    },
    {
      id: "winPercent",
      accessorFn: (row) => numericSortValue(row.winPercent),
      header: ({ column }) => (
        <SortableHeader column={column} title="Win Rate" align="center" />
      ),
      cell: ({ row }) => {
        const val = row.original.winPercent;
        if (val == null || !Number.isFinite(val)) {
          return (
            <div className="text-center font-mono text-muted-foreground">-</div>
          );
        }

        const tier = getWinRateTier(val);
        const floor = row.original.wilsonLowerPercent;

        return (
          <div className="text-center font-mono whitespace-nowrap">
            <Badge
              variant="outline"
              className={tier.badgeClass}
              title={`${tier.label} · ${tier.rangeLabel} win rate${floor != null ? ` · ≥${floor.toFixed(1)}% Wilson floor` : ""}`}
            >
              {val.toFixed(1)}%
              <span className="sr-only">
                {` win rate, ${tier.label}${floor != null ? `, ${floor.toFixed(1)}% Wilson floor` : ""}`}
              </span>
            </Badge>
          </div>
        );
      },
    },
  ];
}
