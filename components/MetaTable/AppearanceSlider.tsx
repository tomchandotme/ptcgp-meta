"use client";

import type { CSSProperties } from "react";
import { cn } from "@/utils/utils";
import {
  APPEARANCE_STOPS,
  appearanceStopIndex,
  appearanceValueText,
  snapToAppearanceStop,
} from "./appearanceStops";

const COMPACT_LABEL_STOPS: ReadonlySet<number> = new Set([
  0, 1, 2, 5, 10, 25, 50,
]);

type AppearanceSliderProps = {
  value: number;
  onChange: (next: number) => void;
  labelledBy: string;
  describedBy: string;
};

export function AppearanceSlider({
  value,
  onChange,
  labelledBy,
  describedBy,
}: AppearanceSliderProps) {
  const snapped = snapToAppearanceStop(value);
  const index = appearanceStopIndex(snapped);
  const last = APPEARANCE_STOPS.length - 1;
  const fill = last === 0 ? "0%" : `${(index / last) * 100}%`;

  return (
    <div className="px-2.5">
      <div className="relative">
        <input
          id="min-appearance"
          type="range"
          min={0}
          max={last}
          step={1}
          value={index}
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          aria-valuetext={appearanceValueText(snapped)}
          onChange={(event) => {
            const nextIndex = Number(event.target.value);
            onChange(APPEARANCE_STOPS[nextIndex] ?? snapped);
          }}
          className="appearance-rail h-8 w-full"
          style={{ "--appearance-fill": fill } as CSSProperties}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 h-2 -translate-y-1/2"
        >
          {APPEARANCE_STOPS.map((stop, i) => (
            <span
              key={stop}
              className={cn(
                "absolute top-0.5 h-1 w-px -translate-x-1/2 rounded-full",
                i <= index ? "bg-primary-foreground/80" : "bg-foreground/25",
              )}
              style={{ left: `${(i / last) * 100}%` }}
            />
          ))}
        </div>
      </div>

      <div aria-hidden="true" className="relative mt-1 h-4">
        {APPEARANCE_STOPS.map((stop, i) => {
          const isActive = i === index;
          const compact = COMPACT_LABEL_STOPS.has(stop);

          return (
            <span
              key={stop}
              className={cn(
                "absolute top-0 font-mono text-[10px] leading-none text-muted-foreground tabular-nums select-none",
                i === 0 && "translate-x-0",
                i === last && "-translate-x-full",
                i !== 0 && i !== last && "-translate-x-1/2",
                isActive && "font-medium text-energy",
                !compact && "hidden sm:block",
              )}
              style={{ left: `${(i / last) * 100}%` }}
            >
              {stop === 0 ? "Any" : stop}
            </span>
          );
        })}
      </div>
    </div>
  );
}
