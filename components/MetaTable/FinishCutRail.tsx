"use client";

import { cn, formatNumber } from "@/utils/utils";
import { FINISH_CUTS, FINISH_CUT_META, type FinishCut } from "./tableFilters";

const SELECTED_TONE: Record<FinishCut, string> = {
  all: "bg-muted text-foreground",
  top4: "bg-energy/10 text-energy",
  champ: "bg-foil/10 text-foil",
};

const SELECTED_TICK: Record<FinishCut, string> = {
  all: "bg-foreground",
  top4: "bg-energy",
  champ: "bg-foil",
};

type FinishCutRailProps = {
  value: FinishCut;
  onChange: (next: FinishCut) => void;
  counts: Record<FinishCut, number>;
  labelledBy: string;
  describedBy: string;
};

export function FinishCutRail({
  value,
  onChange,
  counts,
  labelledBy,
  describedBy,
}: FinishCutRailProps) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className="grid grid-cols-3 rounded-md border bg-card"
    >
      {FINISH_CUTS.map((cut, index) => {
        const selected = value === cut;
        const meta = FINISH_CUT_META[cut];
        const count = counts[cut];
        const last = index === FINISH_CUTS.length - 1;

        return (
          <label
            key={cut}
            className={cn(
              "relative flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 px-1.5 py-2 transition-colors sm:px-2",
              index === 0 && "rounded-l-md",
              last && "rounded-r-md",
              index > 0 && "border-l",
              "has-[:focus-visible]:z-10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background",
              selected
                ? SELECTED_TONE[cut]
                : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
            )}
          >
            <input
              type="radio"
              name="meta-finish-cut"
              value={cut}
              checked={selected}
              onChange={() => onChange(cut)}
              className="absolute inset-0 z-10 cursor-pointer opacity-0"
            />
            <span
              aria-hidden="true"
              className={cn(
                "absolute inset-x-0 top-0 h-1",
                index === 0 && "rounded-tl-md",
                last && "rounded-tr-md",
                selected ? SELECTED_TICK[cut] : "bg-transparent",
              )}
            />
            <span className="text-xs leading-none font-medium">
              {meta.label}
            </span>
            <span
              className={cn(
                "font-display text-lg leading-none font-semibold tabular-nums",
                !selected && "text-foreground",
              )}
            >
              {formatNumber(count)}
            </span>
            <span className="sr-only">{count === 1 ? " deck" : " decks"}</span>
          </label>
        );
      })}
    </div>
  );
}
