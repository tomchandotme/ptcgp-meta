"use client";

import Image from "next/image";
import { ArrowUpRight, Trophy, X } from "lucide-react";
import { Dialog } from "@base-ui/react/dialog";
import type { ChampionSampleMeta, ParsedMetaRow } from "@/utils/crawler";
import { getDeckRoleMeta, hasChampRate } from "@/utils/deckStats";
import { cn, formatNumber, getWinRateTier, parseDeckName } from "@/utils/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface DeckDetailDrawerProps {
  row: ParsedMetaRow | null;
  onClose: () => void;
  championSample?: ChampionSampleMeta;
}

function formatFinishDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function ordinal(n: number): string {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

function buildMatchupsUrl(deckUrl?: string): string | undefined {
  if (!deckUrl) return undefined;
  try {
    const parsed = new URL(deckUrl);
    if (!parsed.pathname.endsWith("/matchups")) {
      parsed.pathname = `${parsed.pathname.replace(/\/$/, "")}/matchups`;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function DeckDetailDrawer({
  row,
  onClose,
  championSample,
}: DeckDetailDrawerProps) {
  const open = row !== null;
  const role = row?.role ? getDeckRoleMeta(row.role) : undefined;
  const tier =
    row?.winPercent != null ? getWinRateTier(row.winPercent) : undefined;
  const names = row ? parseDeckName(row.deck) : [];
  const images = (row?.pokemonImages ?? []).slice(0, 2);
  const matchupsUrl = buildMatchupsUrl(row?.deckUrl);

  const ciMin = 30;
  const ciMax = 70;
  const clampPct = (v: number) =>
    Math.min(100, Math.max(0, ((v - ciMin) / (ciMax - ciMin)) * 100));

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[60] bg-background/70 backdrop-blur-[2px]" />
        <Dialog.Popup
          className={cn(
            "fixed z-[60] flex flex-col overflow-hidden border bg-card text-card-foreground shadow-xl outline-none",
            "inset-x-0 bottom-0 max-h-[min(86dvh,42rem)] rounded-t-xl",
            "sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-[26rem] sm:rounded-none sm:border-y-0 sm:border-r-0",
          )}
        >
          {row ? (
            <>
              <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  {images.length > 0 ? (
                    <div
                      aria-hidden="true"
                      className="flex h-12 w-14 shrink-0 items-center justify-center -space-x-3"
                    >
                      {images.map((src, i) => (
                        <div
                          key={`${src}-${i}`}
                          className={cn("relative size-9 overflow-hidden", {
                            "-mr-3 mb-3": images.length === 2 && i === 0,
                            "mt-3": images.length === 2 && i === 1,
                          })}
                        >
                          <Image
                            src={src}
                            alt=""
                            width={36}
                            height={36}
                            className="pokemon-sprite h-full w-full object-scale-down object-bottom"
                            unoptimized
                          />
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <div className="min-w-0">
                    <Dialog.Title className="font-display text-xl leading-tight font-semibold tracking-tight">
                      {names[0] ?? row.deck}
                    </Dialog.Title>
                    {names.length > 1 ? (
                      <Dialog.Description className="text-sm text-muted-foreground">
                        {names.slice(1).join(" · ")}
                      </Dialog.Description>
                    ) : (
                      <Dialog.Description className="sr-only">
                        Detailed statistics for {row.deck}
                      </Dialog.Description>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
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
                      {tier && row.winPercent != null ? (
                        <Badge
                          variant="outline"
                          className={cn("text-[10px]", tier.badgeClass)}
                        >
                          {tier.label}
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                </div>
                <Dialog.Close
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0"
                      aria-label="Close deck details"
                    />
                  }
                >
                  <X />
                </Dialog.Close>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-md border bg-background/60 p-2.5 text-center">
                    <p className="font-mono text-[10px] text-muted-foreground uppercase">
                      Lists
                    </p>
                    <p className="mt-1 font-mono text-base font-semibold tabular-nums">
                      {row.count != null ? formatNumber(row.count) : "-"}
                    </p>
                  </div>
                  <div className="rounded-md border bg-background/60 p-2.5 text-center">
                    <p className="font-mono text-[10px] text-muted-foreground uppercase">
                      Share
                    </p>
                    <p className="mt-1 font-mono text-base font-semibold tabular-nums">
                      {row.sharePercent != null
                        ? `${row.sharePercent.toFixed(2)}%`
                        : "-"}
                    </p>
                  </div>
                  <div className="rounded-md border bg-background/60 p-2.5 text-center">
                    <p className="font-mono text-[10px] text-muted-foreground uppercase">
                      Matches
                    </p>
                    <p className="mt-1 font-mono text-base font-semibold tabular-nums">
                      {row.total != null ? formatNumber(row.total) : "-"}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 rounded-lg border bg-background/40 p-3.5">
                  <div className="flex items-baseline justify-between">
                    <h3 className="font-mono text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      Win rate &amp; 95% confidence
                    </h3>
                    {row.wins != null && row.losses != null ? (
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {formatNumber(row.wins)}W – {formatNumber(row.losses)}L
                        {row.ties ? ` – ${formatNumber(row.ties)}T` : ""}
                      </span>
                    ) : null}
                  </div>

                  {row.winPercent != null &&
                  row.wilsonLowerPercent != null &&
                  row.wilsonUpperPercent != null ? (
                    <>
                      <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                        <div>
                          <p className="text-[10px] text-muted-foreground uppercase">
                            Floor
                          </p>
                          <p className="text-sm font-semibold text-foreground">
                            {row.wilsonLowerPercent.toFixed(1)}%
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-muted-foreground uppercase">
                            Raw WR
                          </p>
                          <p className="text-sm font-semibold text-foil">
                            {row.winPercent.toFixed(2)}%
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-muted-foreground uppercase">
                            No-Tie WR
                          </p>
                          <p className="text-sm font-semibold text-foreground">
                            {row.decisiveWinPercent != null
                              ? `${row.decisiveWinPercent.toFixed(2)}%`
                              : "-"}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="relative h-2.5 w-full rounded-full bg-muted">
                          {/* 50% break-even marker */}
                          <div
                            aria-hidden="true"
                            className="absolute top-0 bottom-0 w-px bg-foreground/45"
                            style={{ left: `${clampPct(50)}%` }}
                          />
                          {/* 95% Wilson CI span */}
                          <div
                            aria-hidden="true"
                            className="absolute top-0.5 bottom-0.5 rounded-full bg-energy/65"
                            style={{
                              left: `${clampPct(row.wilsonLowerPercent)}%`,
                              width: `${Math.max(2, clampPct(row.wilsonUpperPercent) - clampPct(row.wilsonLowerPercent))}%`,
                            }}
                          />
                          {/* Point estimate dot */}
                          <div
                            aria-hidden="true"
                            className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-card bg-foil"
                            style={{ left: `${clampPct(row.winPercent)}%` }}
                          />
                        </div>
                        <div className="flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                          <span>30%</span>
                          <span>50%</span>
                          <span>70%</span>
                        </div>
                      </div>

                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        95% Wilson interval:{" "}
                        <span className="font-mono text-foreground">
                          {row.wilsonLowerPercent.toFixed(1)}% –{" "}
                          {row.wilsonUpperPercent.toFixed(1)}%
                        </span>
                        . Ties are included in the Limitless denominator.
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No recorded matches yet for this deck list.
                    </p>
                  )}
                </div>

                <div className="space-y-3 rounded-lg border bg-background/40 p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-mono text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      Tournament conversion
                    </h3>
                    {championSample && championSample.tournaments > 0 ? (
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {championSample.tournaments} events (
                        {championSample.minPlayers}+ players)
                      </span>
                    ) : null}
                  </div>

                  {row.sampleEntries != null && row.sampleEntries > 0 ? (
                    <>
                      <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums">
                        <div className="rounded border bg-card p-2">
                          <p className="text-[10px] text-muted-foreground uppercase">
                            Titles
                          </p>
                          <p className="mt-0.5 text-sm font-semibold">
                            {row.titles ?? 0}
                            {hasChampRate(row) && row.champPercent != null ? (
                              <span className="ml-1 text-xs font-normal text-muted-foreground">
                                ({row.champPercent.toFixed(1)}%)
                              </span>
                            ) : null}
                          </p>
                        </div>
                        <div className="rounded border bg-card p-2">
                          <p className="text-[10px] text-muted-foreground uppercase">
                            Top 4
                          </p>
                          <p className="mt-0.5 text-sm font-semibold">
                            {row.topFours ?? 0}
                            {hasChampRate(row) && row.topFourPercent != null ? (
                              <span className="ml-1 text-xs font-normal text-muted-foreground">
                                ({row.topFourPercent.toFixed(1)}%)
                              </span>
                            ) : null}
                          </p>
                        </div>
                        <div className="rounded border bg-card p-2">
                          <p className="text-[10px] text-muted-foreground uppercase">
                            Top 8 cut
                          </p>
                          <p className="mt-0.5 text-sm font-semibold">
                            {row.topCuts ?? 0}
                            {hasChampRate(row) &&
                            row.conversionPercent != null ? (
                              <span className="ml-1 text-xs font-normal text-muted-foreground">
                                ({row.conversionPercent.toFixed(1)}%)
                              </span>
                            ) : null}
                          </p>
                        </div>
                        <div className="rounded border bg-card p-2">
                          <p className="text-[10px] text-muted-foreground uppercase">
                            Top-4 Index
                          </p>
                          <p className="mt-0.5 text-sm font-semibold">
                            {row.topFourIndex != null ? (
                              <span
                                className={cn(
                                  row.topFourIndex >= 1.25 && "text-foil",
                                )}
                              >
                                {row.topFourIndex.toFixed(2)}×
                              </span>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </p>
                        </div>
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Based on{" "}
                        <span className="font-mono text-foreground">
                          {formatNumber(row.sampleEntries)}
                        </span>{" "}
                        sampled entries. Top-4 Index compares actual top-4s to
                        field-size-adjusted expectation (1.00× = average).
                      </p>

                      {row.recentFinishes && row.recentFinishes.length > 0 ? (
                        <div className="space-y-1.5 border-t pt-2.5">
                          <p className="font-mono text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                            Recent top-8 finishes
                          </p>
                          <ul className="space-y-1">
                            {row.recentFinishes.map((finish, idx) => (
                              <li
                                key={`${finish.tournamentId}-${finish.placing}-${idx}`}
                              >
                                <a
                                  href={`https://play.limitlesstcg.com/tournament/${finish.tournamentId}/standings`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-xs transition-colors hover:bg-muted"
                                >
                                  <span className="flex min-w-0 items-center gap-1.5">
                                    {finish.placing === 1 ? (
                                      <Trophy
                                        aria-hidden="true"
                                        className="size-3 shrink-0 text-foil"
                                      />
                                    ) : null}
                                    <span className="shrink-0 font-mono font-semibold text-foreground tabular-nums">
                                      {ordinal(finish.placing)}
                                    </span>
                                    <span className="truncate text-muted-foreground">
                                      {finish.tournamentName}
                                    </span>
                                  </span>
                                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                                    {finish.players}p
                                    {finish.date
                                      ? ` · ${formatFinishDate(finish.date)}`
                                      : ""}
                                  </span>
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No entries recorded in the sampled Standard events.
                    </p>
                  )}
                </div>

                {row.deckUrl ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={row.deckUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
                    >
                      Decklists on Limitless
                      <ArrowUpRight aria-hidden="true" className="size-3.5" />
                    </a>
                    {matchupsUrl ? (
                      <a
                        href={matchupsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                      >
                        Matchups
                        <ArrowUpRight aria-hidden="true" className="size-3.5" />
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
