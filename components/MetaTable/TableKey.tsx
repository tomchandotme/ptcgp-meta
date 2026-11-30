"use client";

import { Info } from "lucide-react";
import { WIN_RATE_TIERS, cn } from "@/utils/utils";

const COLUMN_HELP = [
  { term: "Count", description: "Times this deck list was registered." },
  { term: "Share", description: "Percentage of all registered decks." },
  { term: "Matches", description: "Total games played (wins, losses, ties)." },
  { term: "Win rate", description: "Games won, coloured by performance tier." },
];

export function TableKey() {
  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors group-open:bg-accent group-open:text-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <Info aria-hidden="true" className="size-3.5" />
        Table key
      </summary>

      <div className="absolute right-0 z-30 mt-2 w-72 rounded-lg border bg-card p-3 text-card-foreground shadow-lg">
        <p className="font-display text-sm font-semibold tracking-tight">
          How to read this table
        </p>

        <dl className="mt-2 space-y-1.5">
          {COLUMN_HELP.map(({ term, description }) => (
            <div
              key={term}
              className="grid grid-cols-[4.5rem_1fr] items-baseline gap-2"
            >
              <dt className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
                {term}
              </dt>
              <dd className="text-[11px] leading-relaxed text-muted-foreground">
                {description}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-3 border-t pt-2.5">
          <p className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
            Win rate tiers
          </p>
          <ul className="mt-1.5 grid gap-1">
            {WIN_RATE_TIERS.map((tier) => (
              <li
                key={tier.label}
                className="flex items-center gap-2 text-[11px]"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    tier.swatchClass,
                  )}
                />
                <span className="font-medium text-foreground">
                  {tier.label}
                </span>
                <span className="ml-auto font-mono text-muted-foreground tabular-nums">
                  {tier.rangeLabel}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </details>
  );
}
