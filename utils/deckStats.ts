import type { ParsedMetaRow } from "@/utils/crawler";
import type { ChampionTally } from "@/utils/champions";

const WILSON_Z = 1.96;
const MIN_GAMES_FOR_ROLE = 80;
const MIN_ENTRIES_FOR_RATE = 8;
const STAPLE_SHARE = 3.5;
const SLEEPER_SHARE = 2.5;

export type DeckRole = "champion" | "staple" | "sleeper" | "contender" | "trap";

export interface DeckRoleMeta {
  id: DeckRole;
  label: string;
  description: string;
  chipClass: string;
  swatchClass: string;
}

export const DECK_ROLES: readonly DeckRoleMeta[] = [
  {
    id: "champion",
    label: "Champion",
    description: "Two or more first-place finishes in the sampled events.",
    chipClass: "border-foil/50 bg-foil/10 text-foil",
    swatchClass: "bg-foil",
  },
  {
    id: "staple",
    label: "Staple",
    description: "High share and a win rate of at least 50%.",
    chipClass: "border-energy/50 bg-energy/10 text-energy",
    swatchClass: "bg-energy",
  },
  {
    id: "sleeper",
    label: "Sleeper",
    description: "Low share, but a win rate of at least 52% on enough games.",
    chipClass:
      "border-teal-500/50 bg-teal-500/10 text-teal-600 dark:text-teal-400",
    swatchClass: "bg-teal-500",
  },
  {
    id: "contender",
    label: "Contender",
    description: "Win rate of at least 52% without high meta share.",
    chipClass:
      "border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    swatchClass: "bg-emerald-500",
  },
  {
    id: "trap",
    label: "Trap",
    description: "High share, but a win rate below 48%.",
    chipClass:
      "border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400",
    swatchClass: "bg-rose-500",
  },
];

const ROLE_BY_ID = Object.fromEntries(
  DECK_ROLES.map((role) => [role.id, role]),
) as Record<DeckRole, DeckRoleMeta>;

export function getDeckRoleMeta(role: DeckRole): DeckRoleMeta {
  return ROLE_BY_ID[role];
}

export function roundPct(value: number, decimals = 2): number {
  return +value.toFixed(decimals);
}

/** 95% Wilson lower bound for a binomial win rate. Returns 0..1. */
export function wilsonLowerBound(
  wins: number,
  n: number,
  z = WILSON_Z,
): number {
  if (n <= 0 || wins < 0) return 0;
  const p = Math.min(1, wins / n);
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = p + z2 / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return Math.max(0, (center - margin) / denom);
}

export function classifyRole(row: ParsedMetaRow): DeckRole | undefined {
  if ((row.titles ?? 0) >= 2) return "champion";

  const total = row.total ?? 0;
  const share = row.sharePercent ?? 0;
  const wr = row.winPercent ?? 0;
  if (total < MIN_GAMES_FOR_ROLE) return undefined;

  if (share >= STAPLE_SHARE && wr < 48) return "trap";
  if (share >= STAPLE_SHARE && wr >= 50) return "staple";
  if (share < SLEEPER_SHARE && wr >= 52) return "sleeper";
  if (share >= 1 && wr >= 52) return "contender";
  return undefined;
}

export function hasChampRate(row: ParsedMetaRow): boolean {
  return (row.sampleEntries ?? 0) >= MIN_ENTRIES_FOR_RATE;
}

export function enrichMetaRows(
  rows: ParsedMetaRow[],
  champByDeck?: ReadonlyMap<string, ChampionTally>,
): ParsedMetaRow[] {
  return rows.map((row) => {
    const champ = champByDeck?.get(row.deck);
    const wins = row.wins;
    const total = row.total;
    const wilsonLowerPercent =
      wins != null && total != null && total > 0
        ? roundPct(wilsonLowerBound(wins, total) * 100)
        : undefined;

    const sampleEntries = champ?.sampleEntries;
    const titles = champ?.titles;
    const topCuts = champ?.topCuts;
    const champPercent =
      sampleEntries != null && sampleEntries > 0 && titles != null
        ? roundPct((100 * titles) / sampleEntries)
        : undefined;
    const conversionPercent =
      sampleEntries != null && sampleEntries > 0 && topCuts != null
        ? roundPct((100 * topCuts) / sampleEntries)
        : undefined;

    const merged: ParsedMetaRow = {
      ...row,
      wilsonLowerPercent,
      titles,
      topCuts,
      sampleEntries,
      champPercent,
      conversionPercent,
    };
    merged.role = classifyRole(merged);
    return merged;
  });
}
