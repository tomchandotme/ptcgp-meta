"use client";

import { useState } from "react";
import { ChevronDown, ScatterChart } from "lucide-react";
import type { ParsedMetaRow } from "@/utils/crawler";
import type { DeckRole } from "@/utils/deckStats";
import { cn } from "@/utils/utils";

interface MetaQuadrantChartProps {
  rows: readonly ParsedMetaRow[];
  onSelectDeck: (row: ParsedMetaRow) => void;
}

const ROLE_FILL: Record<DeckRole | "none", string> = {
  champion: "var(--foil)",
  staple: "var(--energy)",
  contender: "#10b981",
  sleeper: "#14b8a6",
  trap: "#f43f5e",
  none: "var(--muted-foreground)",
};

const WIDTH = 680;
const HEIGHT = 260;
const PAD = { top: 20, right: 24, bottom: 34, left: 44 };
const PLOT_W = WIDTH - PAD.left - PAD.right;
const PLOT_H = HEIGHT - PAD.top - PAD.bottom;

export function MetaQuadrantChart({
  rows,
  onSelectDeck,
}: MetaQuadrantChartProps) {
  const [open, setOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const points = rows.filter(
    (r) =>
      r.sharePercent != null &&
      r.sharePercent > 0 &&
      r.winPercent != null &&
      (r.total ?? 0) > 0,
  );

  if (points.length < 2) return null;

  const maxShare = Math.max(
    5,
    Math.ceil(Math.max(...points.map((p) => p.sharePercent ?? 0)) + 1),
  );
  const rawMinWr = Math.min(...points.map((p) => p.winPercent ?? 50));
  const rawMaxWr = Math.max(...points.map((p) => p.winPercent ?? 50));
  const minWr = Math.max(20, Math.floor(Math.min(44, rawMinWr - 2) / 5) * 5);
  const maxWr = Math.min(80, Math.ceil(Math.max(58, rawMaxWr + 2) / 5) * 5);
  const wrSpan = Math.max(10, maxWr - minWr);

  const xOf = (share: number) => PAD.left + (share / maxShare) * PLOT_W;
  const yOf = (wr: number) =>
    PAD.top + PLOT_H - ((wr - minWr) / wrSpan) * PLOT_H;

  const refShareX = xOf(Math.min(3.5, maxShare));
  const refWrY = yOf(50);

  const hovered = hoveredId
    ? points.find((p) => (p.deckId ?? p.deck) === hoveredId)
    : undefined;

  const yTicks = [minWr, 50, maxWr].filter(
    (v, i, arr) => v >= minWr && v <= maxWr && arr.indexOf(v) === i,
  );

  return (
    <div className="rounded-lg border bg-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="inline-flex items-center gap-2">
          <ScatterChart aria-hidden="true" className="size-3.5 text-energy" />
          <span>Meta quadrant map</span>
          <span className="font-mono text-[11px] font-normal text-muted-foreground">
            Share vs. Win Rate ({points.length} decks)
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {open ? (
        <div className="border-t px-3.5 py-3">
          <div className="mb-2 flex min-h-5 flex-wrap items-center justify-between gap-2 text-xs">
            {hovered ? (
              <p className="font-mono text-foreground tabular-nums">
                <span className="font-sans font-semibold">{hovered.deck}</span>
                {" · "}
                {hovered.sharePercent?.toFixed(1)}% share ·{" "}
                {hovered.winPercent?.toFixed(1)}% WR
                {hovered.wilsonLowerPercent != null
                  ? ` (≥${hovered.wilsonLowerPercent.toFixed(1)}% floor)`
                  : ""}
              </p>
            ) : (
              <p className="text-muted-foreground">
                Hover a point to inspect, or click to open full deck breakdown.
              </p>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              role="img"
              aria-label="Scatter plot of meta share versus win rate"
              className="h-auto w-full min-w-[28rem]"
            >
              {/* Plot frame */}
              <rect
                x={PAD.left}
                y={PAD.top}
                width={PLOT_W}
                height={PLOT_H}
                fill="none"
                stroke="var(--border)"
                strokeWidth={1}
              />

              {/* 50% WR reference line */}
              {50 >= minWr && 50 <= maxWr ? (
                <line
                  x1={PAD.left}
                  y1={refWrY}
                  x2={PAD.left + PLOT_W}
                  y2={refWrY}
                  stroke="var(--muted-foreground)"
                  strokeOpacity={0.45}
                  strokeDasharray="4 4"
                />
              ) : null}

              {/* 3.5% Staple share reference line */}
              {3.5 <= maxShare ? (
                <line
                  x1={refShareX}
                  y1={PAD.top}
                  x2={refShareX}
                  y2={PAD.top + PLOT_H}
                  stroke="var(--muted-foreground)"
                  strokeOpacity={0.45}
                  strokeDasharray="4 4"
                />
              ) : null}

              {/* Quadrant labels */}
              <text
                x={PAD.left + 8}
                y={PAD.top + 14}
                fill="var(--muted-foreground)"
                fontSize={10}
                opacity={0.75}
              >
                Sleepers &amp; Contenders
              </text>
              <text
                x={PAD.left + PLOT_W - 8}
                y={PAD.top + 14}
                textAnchor="end"
                fill="var(--muted-foreground)"
                fontSize={10}
                opacity={0.75}
              >
                Staples &amp; Champions
              </text>
              <text
                x={PAD.left + PLOT_W - 8}
                y={PAD.top + PLOT_H - 8}
                textAnchor="end"
                fill="var(--muted-foreground)"
                fontSize={10}
                opacity={0.75}
              >
                Traps
              </text>

              {/* Y ticks */}
              {yTicks.map((tick) => (
                <text
                  key={tick}
                  x={PAD.left - 8}
                  y={yOf(tick) + 3}
                  textAnchor="end"
                  fill="var(--muted-foreground)"
                  fontSize={10}
                  fontFamily="var(--font-mono)"
                >
                  {tick}%
                </text>
              ))}

              {/* X ticks */}
              {[0, Math.round(maxShare / 2), maxShare].map((tick) => (
                <text
                  key={tick}
                  x={xOf(tick)}
                  y={PAD.top + PLOT_H + 16}
                  textAnchor="middle"
                  fill="var(--muted-foreground)"
                  fontSize={10}
                  fontFamily="var(--font-mono)"
                >
                  {tick}%
                </text>
              ))}

              <text
                x={PAD.left + PLOT_W / 2}
                y={HEIGHT - 4}
                textAnchor="middle"
                fill="var(--muted-foreground)"
                fontSize={10}
              >
                Meta share (%)
              </text>

              {/* Data points */}
              {points.map((row) => {
                const key = row.deckId ?? row.deck;
                const cx = xOf(row.sharePercent ?? 0);
                const cy = yOf(row.winPercent ?? 50);
                const isHovered = hoveredId === key;
                const radius = Math.min(
                  9,
                  Math.max(4, Math.sqrt(row.count ?? 4) * 0.75),
                );
                const fill = ROLE_FILL[row.role ?? "none"];

                return (
                  <circle
                    key={key}
                    cx={cx}
                    cy={cy}
                    r={isHovered ? radius + 2 : radius}
                    fill={fill}
                    fillOpacity={isHovered ? 1 : 0.8}
                    stroke="var(--card)"
                    strokeWidth={isHovered ? 2 : 1.25}
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setHoveredId(key)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => onSelectDeck(row)}
                  >
                    <title>
                      {`${row.deck}: ${row.sharePercent?.toFixed(1)}% share, ${row.winPercent?.toFixed(1)}% WR`}
                    </title>
                  </circle>
                );
              })}
            </svg>
          </div>
        </div>
      ) : null}
    </div>
  );
}
