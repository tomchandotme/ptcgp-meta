"use client";

import { Info, X } from "lucide-react";
import { Dialog } from "@base-ui/react/dialog";
import type { ChampionSampleMeta } from "@/utils/crawler";
import { DECK_ROLES } from "@/utils/deckStats";
import { WIN_RATE_TIERS, cn } from "@/utils/utils";
import { Button } from "@/components/ui/button";

export function TableKey({
  championSample,
}: {
  championSample?: ChampionSampleMeta;
}) {
  const sampleClause =
    championSample && championSample.tournaments > 0
      ? `the last ${championSample.tournaments} completed single-deck Standard events with ${championSample.minPlayers}+ players`
      : "recent large completed Standard events";

  const columnHelp = [
    { term: "Count", description: "Times this deck list was registered." },
    {
      term: "Share",
      description:
        "Percentage of tournament players piloting this deck (can sum above 100% when multi-deck events are included).",
    },
    {
      term: "Record",
      description:
        "Wins–losses–ties from Limitless (matches in regular events, individual games in multi-deck events).",
    },
    {
      term: "Champ",
      description: `First-place rate in ${sampleClause} (titles ÷ entries, requires ≥8 entries).`,
    },
    {
      term: "Top 4",
      description: `Top-4 rate in ${sampleClause}. The × figure is the field-size-adjusted Top-4 Index (1.0× = expected average).`,
    },
    {
      term: "Safe WR",
      description:
        "95% Wilson lower bound on win rate, written as 50%+ — penalizes small samples so proven decks outrank lucky streaks.",
    },
    {
      term: "Win rate",
      description:
        "Limitless win rate: wins ÷ (wins + losses + ties), coloured by tier. Mirror matches are included.",
    },
  ];

  return (
    <Dialog.Root>
      <Dialog.Trigger className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[popup-open]:bg-accent data-[popup-open]:text-foreground">
        <Info aria-hidden="true" className="size-3.5" />
        Table key
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[60] bg-background/70 backdrop-blur-[2px]" />
        <Dialog.Popup
          className={cn(
            "fixed z-[60] flex w-auto flex-col overflow-hidden border bg-card text-card-foreground shadow-lg outline-none",
            "inset-x-0 bottom-0 max-h-[min(38rem,calc(100dvh-4.5rem))] rounded-t-xl",
            "sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[min(36rem,82dvh)] sm:w-[25rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg",
            "pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3",
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
            <div className="min-w-0">
              <Dialog.Title className="font-display text-sm font-semibold tracking-tight">
                How to read this table
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[11px] text-muted-foreground">
                Methodology, columns, row tags, and win rate tiers.
              </Dialog.Description>
            </div>
            <Dialog.Close
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0"
                  aria-label="Close table key"
                />
              }
            >
              <X />
            </Dialog.Close>
          </div>

          <div className="overflow-y-auto overscroll-contain px-4 py-3">
            <dl className="space-y-2">
              {columnHelp.map(({ term, description }) => (
                <div
                  key={term}
                  className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-0.5"
                >
                  <dt className="font-mono text-[11px] tracking-wide whitespace-nowrap text-muted-foreground uppercase">
                    {term}
                  </dt>
                  <dd className="min-w-0 text-[11px] leading-relaxed text-muted-foreground">
                    {description}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-3 border-t pt-2.5">
              <p className="font-mono text-[11px] tracking-wide whitespace-nowrap text-muted-foreground uppercase">
                Row tags
              </p>
              <ul className="mt-1.5 grid gap-1.5">
                {DECK_ROLES.map((role) => (
                  <li
                    key={role.id}
                    className="flex items-start gap-2 text-[11px]"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-1 size-2 shrink-0 rounded-full",
                        role.swatchClass,
                      )}
                    />
                    <span className="min-w-0">
                      <span className="font-medium text-foreground">
                        {role.label}
                      </span>
                      <span className="block text-muted-foreground">
                        {role.description}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-3 border-t pt-2.5">
              <p className="font-mono text-[11px] tracking-wide whitespace-nowrap text-muted-foreground uppercase">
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
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
