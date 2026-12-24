import type { ParsedMetaRow } from "@/utils/crawler";
import {
  rollupTalliesToArchetypes,
  type ChampionTally,
} from "@/utils/champions";

const WILSON_Z = 1.96;
const MIN_GAMES_FOR_ROLE = 80;
const MIN_GAMES_FOR_CHAMPION = 40;
const MIN_ENTRIES_FOR_RATE = 8;
const STAPLE_SHARE = 3.5;
const CONTENDER_MIN_SHARE = 2.0;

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
    description:
      "Two or more titles in sampled events with at least 48% win rate on 40+ matches.",
    chipClass: "border-foil/50 bg-foil/10 text-foil",
    swatchClass: "bg-foil",
  },
  {
    id: "staple",
    label: "Staple",
    description: "High share (≥3.5%) and at least a 50% win rate.",
    chipClass: "border-energy/50 bg-energy/10 text-energy",
    swatchClass: "bg-energy",
  },
  {
    id: "contender",
    label: "Contender",
    description:
      "Mid share (2–3.5%) with ≥51% win rate and ≥45% Wilson confidence floor.",
    chipClass:
      "border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    swatchClass: "bg-emerald-500",
  },
  {
    id: "sleeper",
    label: "Sleeper",
    description:
      "Low share (<2%) with ≥52% win rate and ≥44% Wilson floor on 80+ matches.",
    chipClass:
      "border-teal-500/50 bg-teal-500/10 text-teal-600 dark:text-teal-400",
    swatchClass: "bg-teal-500",
  },
  {
    id: "trap",
    label: "Trap",
    description: "High share (≥3.5%), but a win rate below 48%.",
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

/** 95% Wilson score interval for a binomial win rate. Returns values in 0..1. */
export function wilsonBounds(
  wins: number,
  n: number,
  z = WILSON_Z,
): { lower: number; upper: number } {
  if (n <= 0 || wins < 0) return { lower: 0, upper: 0 };
  const p = Math.min(1, wins / n);
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = p + z2 / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return {
    lower: Math.max(0, (center - margin) / denom),
    upper: Math.min(1, (center + margin) / denom),
  };
}

/** 95% Wilson lower bound for a binomial win rate. Returns 0..1. */
export function wilsonLowerBound(
  wins: number,
  n: number,
  z = WILSON_Z,
): number {
  return wilsonBounds(wins, n, z).lower;
}

/** Win percentage excluding ties: wins / (wins + losses) * 100. */
export function decisiveWinPercent(
  wins: number | undefined,
  losses: number | undefined,
): number | undefined {
  if (wins == null || losses == null) return undefined;
  const decisive = wins + losses;
  if (decisive <= 0) return undefined;
  return roundPct((100 * wins) / decisive);
}

export function classifyRole(row: ParsedMetaRow): DeckRole | undefined {
  const total = row.total ?? 0;
  const share = row.sharePercent ?? 0;
  const wr = row.winPercent ?? 0;
  const floor =
    row.wilsonLowerPercent ??
    (row.wins != null && total > 0
      ? roundPct(wilsonLowerBound(row.wins, total) * 100)
      : 0);

  if ((row.titles ?? 0) >= 2 && total >= MIN_GAMES_FOR_CHAMPION && wr >= 48) {
    return "champion";
  }

  if (total < MIN_GAMES_FOR_ROLE) return undefined;

  if (share >= STAPLE_SHARE && wr < 48) return "trap";
  if (share >= STAPLE_SHARE && wr >= 50) return "staple";
  if (
    share >= CONTENDER_MIN_SHARE &&
    share < STAPLE_SHARE &&
    wr >= 51 &&
    floor >= 45
  ) {
    return "contender";
  }
  if (share < CONTENDER_MIN_SHARE && wr >= 52 && floor >= 44) {
    return "sleeper";
  }
  return undefined;
}

export function hasChampRate(row: ParsedMetaRow): boolean {
  return (row.sampleEntries ?? 0) >= MIN_ENTRIES_FOR_RATE;
}

export interface EnrichMetaOptions {
  /** When true, roll variant-level champion tallies up to combined archetype slugs. */
  combine?: boolean;
}

export function enrichMetaRows(
  rows: ParsedMetaRow[],
  champByDeck?: ReadonlyMap<string, ChampionTally>,
  options: EnrichMetaOptions = {},
): ParsedMetaRow[] {
  const resolvedChampMap =
    champByDeck && options.combine
      ? rollupTalliesToArchetypes(
          champByDeck,
          rows.map((r) => r.deckId).filter((id): id is string => Boolean(id)),
        )
      : champByDeck;

  return rows.map((row) => {
    const champ =
      (row.deckId ? resolvedChampMap?.get(row.deckId) : undefined) ??
      (!row.deckId ? resolvedChampMap?.get(row.deck) : undefined);

    const wins = row.wins;
    const total = row.total;
    const hasGames = wins != null && total != null && total > 0;
    const bounds = hasGames ? wilsonBounds(wins, total) : undefined;
    const wilsonLowerPercent = bounds
      ? roundPct(bounds.lower * 100)
      : undefined;
    const wilsonUpperPercent = bounds
      ? roundPct(bounds.upper * 100)
      : undefined;

    const sampleEntries = champ?.sampleEntries;
    const titles = champ?.titles;
    const topFours = champ?.topFours;
    const topCuts = champ?.topCuts;
    const rate = (count: number | undefined) =>
      sampleEntries != null && sampleEntries > 0 && count != null
        ? roundPct((100 * count) / sampleEntries)
        : undefined;

    const topFourIndex =
      champ &&
      champ.expectedTopFours > 0 &&
      (sampleEntries ?? 0) >= MIN_ENTRIES_FOR_RATE
        ? roundPct(champ.topFours / champ.expectedTopFours, 2)
        : undefined;

    const merged: ParsedMetaRow = {
      ...row,
      wilsonLowerPercent,
      wilsonUpperPercent,
      decisiveWinPercent: decisiveWinPercent(row.wins, row.losses),
      titles,
      topFours,
      topCuts,
      sampleEntries,
      champPercent: rate(titles),
      topFourPercent: rate(topFours),
      conversionPercent: rate(topCuts),
      topFourIndex,
      bestPlacing: champ?.bestPlacing,
      recentFinishes: champ?.recentFinishes,
    };
    merged.role = classifyRole(merged);
    return merged;
  });
}
