import type { ParsedMetaRow } from "@/utils/crawler";

export const FINISH_CUTS = ["all", "top4", "champ"] as const;

export type FinishCut = (typeof FINISH_CUTS)[number];

export const DEFAULT_FINISH_CUT: FinishCut = "all";

export const FINISH_CUT_META: Record<
  FinishCut,
  { label: string; help: string }
> = {
  all: {
    label: "All",
    help: "Every deck that matches search and appearances.",
  },
  top4: {
    label: "Top 4",
    help: "Decks with a top-4 finish in the sampled events.",
  },
  champ: {
    label: "Champ",
    help: "Decks with a first-place finish in the sampled events.",
  },
};

export type TableFilterState = {
  query: string;
  minAppearance: number;
  cut: FinishCut;
};

export function matchesFinishCut(row: ParsedMetaRow, cut: FinishCut): boolean {
  if (cut === "all") return true;
  if (cut === "champ") return (row.titles ?? 0) > 0;
  return (row.topFours ?? 0) > 0 || (row.titles ?? 0) > 0;
}

export function matchesTableFilters(
  row: ParsedMetaRow,
  { query, minAppearance, cut }: TableFilterState,
): boolean {
  if ((row.count ?? 0) < minAppearance) return false;

  const q = query.trim().toLowerCase();
  if (q !== "" && !row.deck.toLowerCase().includes(q)) return false;

  return matchesFinishCut(row, cut);
}

export function countFinishCuts(
  rows: readonly ParsedMetaRow[],
  filters: Omit<TableFilterState, "cut">,
): Record<FinishCut, number> {
  const matching = rows.filter((row) =>
    matchesTableFilters(row, { ...filters, cut: "all" }),
  );

  const counts: Record<FinishCut, number> = {
    all: matching.length,
    top4: 0,
    champ: 0,
  };

  for (const row of matching) {
    if (matchesFinishCut(row, "top4")) counts.top4 += 1;
    if (matchesFinishCut(row, "champ")) counts.champ += 1;
  }

  return counts;
}

export function finishHelpText(cut: FinishCut): string {
  return FINISH_CUT_META[cut].help;
}
