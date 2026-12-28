import type { Metadata } from "next";
import {
  buildMetaUrl,
  getPageData,
  isSnapshotStale,
  sanitizeFormat,
  sanitizeSetCode,
  type MetaQueryOptions,
} from "@/utils/crawler";
import { parseSetInfo } from "@/utils/utils";
import { MetaScopeControls } from "@/components/MetaScopeControls";
import { MetaTable } from "@/components/MetaTable";
import { PageFooter, PageHeader, PageShell } from "@/components/PageChrome";
import { ReloadButton } from "@/components/ReloadButton";

export const revalidate = 3600;

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseMetaQuery(params: RawSearchParams): MetaQueryOptions {
  const combineRaw = firstParam(params.combine)?.toLowerCase();
  return {
    set: sanitizeSetCode(firstParam(params.set)),
    format: sanitizeFormat(firstParam(params.format)),
    combine: combineRaw === "1" || combineRaw === "true",
  };
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}): Promise<Metadata> {
  const query = parseMetaQuery(await searchParams);
  try {
    const pageData = await getPageData(query);
    const info = parseSetInfo(pageData.set);
    const setPrefix = info?.code
      ? `${info.code} — ${info.name}`
      : (info?.name ?? "Current Meta");
    const formatSuffix = query.format === "NOEX" ? " (NOEX)" : "";
    const topDecks = pageData.rows
      .slice(0, 3)
      .map((r) => r.deck)
      .join(", ");

    const title = `${setPrefix}${formatSuffix} | PTCGP Meta`;
    const description = topDecks
      ? `Pokémon TCG Pocket ${setPrefix}${formatSuffix} tournament meta: ${topDecks}, deck shares, Wilson-adjusted win rates, and top-4 finish rates from Limitless TCG.`
      : `Pokémon TCG Pocket ${setPrefix}${formatSuffix} tournament deck shares, win rates, and finish rates from Limitless TCG.`;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: "website",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
      },
    };
  } catch {
    return {};
  }
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const query = parseMetaQuery(await searchParams);
  const pageData = await getPageData(query);
  const {
    rows: data,
    set: currentSet,
    setCode,
    defaultSetCode,
    format,
    combine,
    availableSets,
    availableFormats,
    championSample,
    fetchedAt,
  } = pageData;

  const sourceUrl = buildMetaUrl({ set: setCode, format, combine });
  const isStale = isSnapshotStale(fetchedAt);

  return (
    <PageShell>
      <PageHeader
        set={currentSet}
        format={format}
        fetchedAt={fetchedAt}
        isStale={isStale}
        sourceUrl={sourceUrl}
        championSample={championSample}
      />

      <MetaScopeControls
        setCode={setCode}
        defaultSetCode={defaultSetCode}
        format={format}
        combine={combine}
        availableSets={availableSets}
        availableFormats={availableFormats}
      />

      {!data || data.length === 0 ? (
        <div className="flex min-h-100 flex-col items-center justify-center rounded-lg border border-dashed bg-card px-6 text-center">
          <p className="text-[0.65rem] font-semibold tracking-[0.22em] text-foil uppercase">
            No data
          </p>
          <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
            No decks to show
          </h2>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            {format === "NOEX"
              ? "Limitless has no NOEX tournament results for this set yet. Switch back to Standard or choose an earlier set."
              : "Limitless did not return a meta table for this selection. It may be between tournaments — try again shortly."}
          </p>
          <ReloadButton className="mt-6" />
        </div>
      ) : (
        <MetaTable
          data={data}
          championSample={championSample}
          combine={combine}
        />
      )}

      <PageFooter />
    </PageShell>
  );
}
