import type { ParsedMetaRow } from "@/utils/crawler";
import type { DeckRole } from "@/utils/deckStats";

export const FINISH_CUTS = ["all", "top4", "champ"] as const;

export type FinishCut = (typeof FINISH_CUTS)[number];

export const DEFAULT_FINISH_CUT: FinishCut = "all";

export const ROLE_FILTERS = [
  "all",
  "champion",
  "staple",
  "contender",
  "sleeper",
  "trap",
] as const;

export type RoleFilter = (typeof ROLE_FILTERS)[number];

export const DEFAULT_ROLE_FILTER: RoleFilter = "all";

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
  role?: RoleFilter;
};

export function matchesFinishCut(row: ParsedMetaRow, cut: FinishCut): boolean {
  if (cut === "all") return true;
  if (cut === "champ") return (row.titles ?? 0) > 0;
  return (row.topFours ?? 0) > 0 || (row.titles ?? 0) > 0;
}

export function matchesRoleFilter(
  row: ParsedMetaRow,
  role: RoleFilter = DEFAULT_ROLE_FILTER,
): boolean {
  if (role === "all") return true;
  return row.role === role;
}

export function matchesTableFilters(
  row: ParsedMetaRow,
  { query, minAppearance, cut, role = DEFAULT_ROLE_FILTER }: TableFilterState,
): boolean {
  if ((row.count ?? 0) < minAppearance) return false;

  const q = query.trim().toLowerCase();
  if (q !== "" && !row.deck.toLowerCase().includes(q)) return false;

  if (!matchesFinishCut(row, cut)) return false;
  return matchesRoleFilter(row, role);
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

export function countRoles(
  rows: readonly ParsedMetaRow[],
  filters: Omit<TableFilterState, "role">,
): Record<DeckRole, number> {
  const counts: Record<DeckRole, number> = {
    champion: 0,
    staple: 0,
    contender: 0,
    sleeper: 0,
    trap: 0,
  };

  for (const row of rows) {
    if (!matchesTableFilters(row, { ...filters, role: "all" })) continue;
    if (row.role) counts[row.role] += 1;
  }

  return counts;
}

export function finishHelpText(cut: FinishCut): string {
  return FINISH_CUT_META[cut].help;
}
