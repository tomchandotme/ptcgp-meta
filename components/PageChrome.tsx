import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import type { ChampionSampleMeta, MetaFormat } from "@/utils/crawler";
import { formatNumber, parseSetInfo } from "@/utils/utils";

const DEFAULT_DATA_SOURCE_URL =
  "https://play.limitlesstcg.com/decks?game=POCKET";

const listFormatter = new Intl.ListFormat("en-US", {
  style: "long",
  type: "conjunction",
});

function formatSnapshotTime(iso?: string): string | undefined {
  if (!iso) return undefined;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(date);
}

export function PageShell({ children }: { children: ReactNode }) {
  return (
    <main className="container mx-auto max-w-5xl px-4 py-6">{children}</main>
  );
}

export function PageHeader({
  set,
  format = "STANDARD",
  fetchedAt,
  sourceUrl = DEFAULT_DATA_SOURCE_URL,
  championSample,
}: {
  set?: string;
  format?: MetaFormat;
  fetchedAt?: string;
  sourceUrl?: string;
  championSample?: ChampionSampleMeta;
}) {
  const info = parseSetInfo(set);

  const stats = [
    info?.tournaments != null
      ? `${formatNumber(info.tournaments)} tournaments`
      : null,
    info?.players != null ? `${formatNumber(info.players)} players` : null,
    info?.matches != null
      ? `${formatNumber(info.matches)} matches/games`
      : null,
  ].filter((stat): stat is string => stat !== null);

  const statsText = stats.length > 0 ? listFormatter.format(stats) : undefined;
  const snapshotTime = formatSnapshotTime(fetchedAt);

  return (
    <header className="mb-5 border-b pb-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.65rem] font-semibold tracking-[0.18em] text-foil uppercase sm:tracking-[0.22em]">
            <span>Pokémon TCG Pocket</span>
            <span aria-hidden="true" className="h-px w-5 bg-foil/50" />
            <span className="text-muted-foreground">
              {info?.code ? `Set ${info.code}` : "Current meta"}
              {format === "NOEX" ? " · NOEX" : ""}
            </span>
          </p>

          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            {info ? (
              <>
                <span className="sr-only">Pokémon TCG Pocket meta: </span>
                {info.name}
              </>
            ) : (
              "Pokémon TCG Pocket Meta"
            )}
          </h1>

          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {statsText ? (
              <>
                Deck shares and win rates across {statsText}
                {championSample && championSample.tournaments > 0
                  ? `; title and top-4 rates sampled from the latest ${championSample.tournaments} Standard events (${championSample.minPlayers}+ players).`
                  : "."}
              </>
            ) : info?.description ? (
              info.description
            ) : (
              "Live deck shares and win rates from the competitive Pokémon TCG Pocket scene."
            )}
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-1 text-xs text-muted-foreground sm:items-end">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-energy"
            />
            {snapshotTime
              ? `Cached hourly · ${snapshotTime} UTC`
              : "Refreshes hourly"}
          </span>
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-sm transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Data from Limitless TCG
            <ArrowUpRight aria-hidden="true" className="size-3" />
          </a>
        </div>
      </div>
    </header>
  );
}

export function PageFooter() {
  return (
    <footer className="mt-16 flex flex-col gap-1.5 border-t pt-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <p>© {new Date().getFullYear()} PTCGP Meta</p>
      <p>Unofficial fan tracker · Not affiliated with The Pokémon Company.</p>
    </footer>
  );
}
