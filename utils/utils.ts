import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const numberFormatter = new Intl.NumberFormat("en-US");

/** Format an integer with thousands separators (e.g. 1,167). */
export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export interface WinRateTier {
  /** Inclusive lower bound for the tier. */
  min: number;
  label: string;
  rangeLabel: string;
  badgeClass: string;
  swatchClass: string;
}

/**
 * Sequential emerald → rose heat scale; [49, 51) is a neutral band around 50%.
 * Shared by the table badges and the "Table key" legend so the thresholds
 * only need to be maintained in one place.
 */
export const WIN_RATE_TIERS: readonly WinRateTier[] = [
  {
    min: 55,
    label: "S-tier",
    rangeLabel: "55%+",
    badgeClass:
      "border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    swatchClass: "bg-emerald-500",
  },
  {
    min: 51,
    label: "Tier 1",
    rangeLabel: "51–54.9%",
    badgeClass:
      "border-teal-500/50 bg-teal-500/10 text-teal-600 dark:text-teal-400",
    swatchClass: "bg-teal-500",
  },
  {
    min: 49,
    label: "Tier 2",
    rangeLabel: "49–50.9%",
    badgeClass:
      "border-slate-500/50 bg-slate-500/10 text-slate-600 dark:text-slate-400",
    swatchClass: "bg-slate-500",
  },
  {
    min: 47.5,
    label: "Tier 3",
    rangeLabel: "47.5–48.9%",
    badgeClass:
      "border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    swatchClass: "bg-amber-500",
  },
  {
    min: Number.NEGATIVE_INFINITY,
    label: "Tier 4",
    rangeLabel: "<47.5%",
    badgeClass:
      "border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400",
    swatchClass: "bg-rose-500",
  },
];

/** Resolve the performance tier for a win rate percentage. */
export function getWinRateTier(winRate: number): WinRateTier {
  return (
    WIN_RATE_TIERS.find((tier) => winRate >= tier.min) ??
    WIN_RATE_TIERS[WIN_RATE_TIERS.length - 1]
  );
}

/**
 * Returns Tailwind CSS classes for win rate badges based on performance tiers.
 *
 * @param winRate - The win rate percentage
 * @returns Class string for the badge
 */
export function getWinRateColor(winRate: number): string {
  return getWinRateTier(winRate).badgeClass;
}

export interface SetInfo {
  /** Set code from the selected Limitless option, e.g. "B4a". */
  code?: string;
  /** Human-readable set name without the code or trailing description. */
  name: string;
  /** Trailing parenthetical from Limitless, e.g. "209 tournaments, …". */
  description?: string;
  tournaments?: number;
  players?: number;
  matches?: number;
}

const parseStat = (text: string | undefined, unit: string) => {
  if (!text) return undefined;

  const match = text.match(new RegExp(`([\\d,]+)\\s+${unit}\\b`, "i"));
  if (!match?.[1]) return undefined;

  const value = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(value) ? value : undefined;
};

/**
 * Split the scraped set label into display-friendly pieces.
 *
 * Example:
 * "B4a - Team Rocket's Ambition (209 tournaments, 14964 players, 38800 matches/games*)"
 * → { code: "B4a", name: "Team Rocket's Ambition", tournaments: 209, … }
 */
export function parseSetInfo(label?: string): SetInfo | undefined {
  const normalized = label?.trim().replace(/\s+/g, " ");
  if (!normalized) return undefined;

  const descriptionMatch = normalized.match(/\s*\(([^)]*)\)\s*$/);
  const description = descriptionMatch?.[1]?.trim() || undefined;
  const title = (
    descriptionMatch ? normalized.slice(0, descriptionMatch.index) : normalized
  ).trim();

  const codeMatch = title.match(/^([A-Za-z]+\d+[a-z]?)\s*[-–—]\s*(.+)$/);
  const code = codeMatch?.[1]?.trim();
  const name = (codeMatch?.[2] ?? title).trim() || normalized;

  return {
    code,
    name,
    description,
    tournaments: parseStat(description, "tournaments?"),
    players: parseStat(description, "players?"),
    matches: parseStat(description, "matches?"),
  };
}

const DECK_NAME_PREFIXES = [
  "Mega",
  "Alolan",
  "Galarian",
  "Hisuian",
  "Paldean",
  "Teal Mask",
  "Wellspring Mask",
  "Hearthflame Mask",
  "Cornerstone Mask",
  "Team Rocket's",
  "Team Rocket",
  "Dawn Wings",
  "Dusk Mane",
  "Rapid Strike",
  "Single Strike",
];

/**
 * Multi-word / irregular species from the PTCGP card list that the generic
 * Capitalized-token matcher would split (Tapu, paradox beasts, Rotom forms, etc.).
 */
const DECK_NAME_SPECIES = [
  "Type: Null",
  "Mr. Mime",
  "Mr. Rime",
  "Mime Jr.",
  "Farfetch'd",
  "Tapu Koko",
  "Tapu Lele",
  "Tapu Bulu",
  "Tapu Fini",
  "Flutter Mane",
  "Great Tusk",
  "Scream Tail",
  "Brute Bonnet",
  "Slither Wing",
  "Sandy Shocks",
  "Iron Treads",
  "Iron Bundle",
  "Iron Hands",
  "Iron Jugulis",
  "Iron Moth",
  "Iron Thorns",
  "Roaring Moon",
  "Iron Valiant",
  "Walking Wake",
  "Iron Leaves",
  "Gouging Fire",
  "Raging Bolt",
  "Iron Boulder",
  "Iron Crown",
  "Fan Rotom",
  "Frost Rotom",
  "Heat Rotom",
  "Mow Rotom",
  "Wash Rotom",
  "Ultra Necrozma",
  "Jangmo-o",
  "Hakamo-o",
  "Kommo-o",
  "Porygon2",
  "Nidoran♀",
  "Nidoran♂",
  "Flabébé",
];

const DECK_NAME_SUFFIXES = [
  "X",
  "Y",
  "ex",
  "Sunny Form",
  "Rainy Form",
  "Snowy Form",
];

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const toPatternAlt = (values: readonly string[]) =>
  [...values]
    .sort((a, b) => b.length - a.length)
    .map((value) => escapeRegExp(value).replace(/'/g, "['\u2019]"))
    .join("|");

const STANDARD_SPECIES =
  "[A-Z][A-Za-z\\u00C0-\\u024F]*\\d?(?:-[A-Za-z]+)*[♀♂]?";

const DECK_NAME_PATTERN_SOURCE = `(?:(?:${toPatternAlt(DECK_NAME_PREFIXES)})\\s+)*(?:${toPatternAlt(DECK_NAME_SPECIES)}|${STANDARD_SPECIES})(?:\\s+(?:${toPatternAlt(DECK_NAME_SUFFIXES)}))*`;

const DECK_NAME_PATTERN = new RegExp(DECK_NAME_PATTERN_SOURCE, "g");

/**
 * Parses a deck name into individual Pokémon names.
 * Handles prefixes like "Mega", "Team Rocket's", regional prefixes
 * ("Alolan", "Galarian", "Hisuian", "Paldean"), multi-word species from the
 * PTCGP card list, and suffixes like "ex".
 *
 * Example: "Mega Alolan Exeggutor ex" -> ["Mega Alolan Exeggutor ex"]
 * Example: "Palkia ex Dialga ex" -> ["Palkia ex", "Dialga ex"]
 * Example: "Team Rocket's Weezing ex Hoopa ex" -> ["Team Rocket's Weezing ex", "Hoopa ex"]
 */
export function parseDeckName(deck: string): string[] {
  if (!deck) return [];

  // Reset lastIndex — global regex is stateful across calls
  DECK_NAME_PATTERN.lastIndex = 0;
  const matches = deck.match(DECK_NAME_PATTERN);
  return matches || [deck];
}
