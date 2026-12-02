const TOURNAMENTS_URL =
  "https://play.limitlesstcg.com/api/tournaments?game=POCKET&limit=60";
const STANDINGS_URL = (id: string) =>
  `https://play.limitlesstcg.com/api/tournaments/${id}/standings`;

export const CHAMPION_SAMPLE_SIZE = 16;
export const CHAMPION_MIN_PLAYERS = 32;
export const CHAMPION_TOP_FOUR = 4;
export const CHAMPION_TOP_CUT = 8;
const CHAMPION_FETCH_TIMEOUT_MS = 5_000;
const CHAMPION_CONCURRENCY = 6;

export interface ChampionTally {
  titles: number;
  topFours: number;
  topCuts: number;
  sampleEntries: number;
}

export interface ChampionSampleMeta {
  tournaments: number;
  minPlayers: number;
}

export interface StandingPlayer {
  placing?: number | null;
  deck?: { name?: string | null } | null;
}

export interface TournamentSummary {
  id: string;
  players?: number;
}

export interface ChampionSample {
  byDeck: Map<string, ChampionTally>;
  tournaments: number;
  minPlayers: number;
}

const emptySample = (): ChampionSample => ({
  byDeck: new Map(),
  tournaments: 0,
  minPlayers: CHAMPION_MIN_PLAYERS,
});

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(CHAMPION_FETCH_TIMEOUT_MS),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Champion fetch failed: ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await fn(items[i] as T);
    }
  };
  const workers = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workers }, () => worker()));
  return results;
}

export function emptyChampionTally(): ChampionTally {
  return { titles: 0, topFours: 0, topCuts: 0, sampleEntries: 0 };
}

export function tallyStandings(
  standings: readonly StandingPlayer[],
  byDeck: Map<string, ChampionTally>,
): void {
  for (const player of standings) {
    const name = player.deck?.name?.trim();
    if (!name) continue;

    const current = byDeck.get(name) ?? emptyChampionTally();
    current.sampleEntries += 1;
    const placing = player.placing;
    if (placing === 1) current.titles += 1;
    if (
      typeof placing === "number" &&
      placing > 0 &&
      placing <= CHAMPION_TOP_FOUR
    ) {
      current.topFours += 1;
    }
    if (
      typeof placing === "number" &&
      placing > 0 &&
      placing <= CHAMPION_TOP_CUT
    ) {
      current.topCuts += 1;
    }
    byDeck.set(name, current);
  }
}

export async function loadChampionSample(): Promise<ChampionSample> {
  const tournaments = await fetchJson<TournamentSummary[]>(TOURNAMENTS_URL);
  const selected = tournaments
    .filter((t) => (t.players ?? 0) >= CHAMPION_MIN_PLAYERS && t.id)
    .slice(0, CHAMPION_SAMPLE_SIZE);

  if (selected.length === 0) return emptySample();

  const byDeck = new Map<string, ChampionTally>();
  let used = 0;

  const batches = await mapLimit(selected, CHAMPION_CONCURRENCY, async (t) => {
    try {
      return await fetchJson<StandingPlayer[]>(STANDINGS_URL(t.id));
    } catch (error) {
      console.error("Champion standings fetch error:", t.id, error);
      return null;
    }
  });

  for (const standings of batches) {
    if (!standings || standings.length === 0) continue;
    tallyStandings(standings, byDeck);
    used += 1;
  }

  return {
    byDeck,
    tournaments: used,
    minPlayers: CHAMPION_MIN_PLAYERS,
  };
}
