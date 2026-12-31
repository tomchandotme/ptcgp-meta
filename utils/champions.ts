import { unstable_cache } from "next/cache";

export const TOURNAMENTS_LIMIT = 60;
const TOURNAMENTS_URL = `https://play.limitlesstcg.com/api/tournaments?game=POCKET&limit=${TOURNAMENTS_LIMIT}`;
const STANDINGS_URL = (id: string) =>
  `https://play.limitlesstcg.com/api/tournaments/${id}/standings`;

export const CHAMPION_SAMPLE_SIZE = 16;
export const CHAMPION_MIN_PLAYERS = 32;
export const CHAMPION_TOP_FOUR = 4;
export const CHAMPION_TOP_CUT = 8;
export const CHAMPION_REVALIDATE_SECONDS = 3600;
const STANDINGS_CACHE_REVALIDATE_SECONDS = 86_400 * 14;
const CHAMPION_FETCH_TIMEOUT_MS = 6_000;
const CHAMPION_TOTAL_BUDGET_MS = 8_000;
const CHAMPION_CONCURRENCY = 3;
const CHAMPION_MAX_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 350;
const MAX_RETRY_WAIT_MS = 5_000;
const RATE_LIMIT_RESERVE = 1;
const MAX_RECENT_FINISHES = 6;
const FALLBACK_MAX_AGE_MS = 86_400 * 1000;
const MAX_FALLBACK_ENTRIES = 8;

export function normalizeMaxStandardTournaments(
  max?: number,
): number | undefined {
  if (max == null || !Number.isFinite(max) || max <= 0) return undefined;
  const floored = Math.floor(max);
  return floored >= TOURNAMENTS_LIMIT ? undefined : floored;
}

export class RateLimitError extends Error {
  readonly status = 429;
  readonly retryAfterMs?: number;

  constructor(message: string, retryAfterMs?: number) {
    super(message);
    this.name = "RateLimitError";
    this.retryAfterMs = retryAfterMs;
  }
}

class NonRetryableHttpError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "NonRetryableHttpError";
    this.status = status;
  }
}

export function parseRetryAfterMs(headers: Headers): number | undefined {
  const retryAfter = headers.get("retry-after")?.trim();
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.round(seconds * 1000);
    }
    const parsedDate = Date.parse(retryAfter);
    if (!Number.isNaN(parsedDate)) {
      return Math.max(0, parsedDate - Date.now());
    }
  }

  // IETF RateLimit header, e.g. `"50-in-5min"; r=0; t=212`
  const rateLimit = headers.get("ratelimit");
  const resetMatch = rateLimit?.match(/\bt=(\d+)\b/i);
  if (resetMatch?.[1]) {
    const seconds = Number(resetMatch[1]);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.round(seconds * 1000);
    }
  }

  return undefined;
}

export function parseRateLimitRemaining(headers: Headers): number | undefined {
  // IETF RateLimit header, e.g. `"50-in-5min"; r=48; t=212`
  const rateLimit = headers.get("ratelimit");
  const match = rateLimit?.match(/\br=(\d+)\b/i);
  if (!match?.[1]) return undefined;
  const remaining = Number(match[1]);
  return Number.isFinite(remaining) && remaining >= 0 ? remaining : undefined;
}

class UnfinishedTournamentError extends Error {
  constructor(tournamentId: string) {
    super(`Tournament ${tournamentId} is not yet completed`);
    this.name = "UnfinishedTournamentError";
  }
}

export interface RecentFinish {
  tournamentId: string;
  tournamentName: string;
  date: string;
  players: number;
  placing: number;
}

export interface ChampionTally {
  titles: number;
  topFours: number;
  topCuts: number;
  sampleEntries: number;
  expectedTitles: number;
  expectedTopFours: number;
  bestPlacing?: number;
  recentFinishes?: RecentFinish[];
}

export interface ChampionSampleMeta {
  tournaments: number;
  minPlayers: number;
  fromDate?: string;
  toDate?: string;
}

export interface StandingDeckRef {
  id?: string | null;
  name?: string | null;
}

export interface StandingPlayer {
  placing?: number | null;
  deck?: StandingDeckRef | null;
  decks?: Record<string, StandingDeckRef | null> | null;
}

export interface TournamentSummary {
  id: string;
  name?: string;
  date?: string;
  format?: string | null;
  players?: number;
}

export interface ChampionSample {
  byDeck: Map<string, ChampionTally>;
  tournaments: number;
  minPlayers: number;
  fromDate?: string;
  toDate?: string;
}

export interface LoadChampionSampleOptions {
  /** Upper bound of Standard tournaments belonging to the active set. */
  maxStandardTournaments?: number;
  /** Optional custom fetch implementation for tests. */
  fetchFn?: typeof fetch;
  /** Optional delay override (ms) for retry tests. */
  retryBaseDelayMs?: number;
  /** Optional UTC hour bucket key for shared cache alignment. */
  hourBucket?: string;
  /** Optional total time budget (ms) before returning partial results. */
  totalBudgetMs?: number;
}

const emptySample = (): ChampionSample => ({
  byDeck: new Map(),
  tournaments: 0,
  minPlayers: CHAMPION_MIN_PLAYERS,
});

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const isRetryableStatus = (status: number) => status === 429 || status >= 500;

interface JsonFetchResult<T> {
  data: T;
  rateLimitRemaining?: number;
}

async function fetchJsonWithRetry<T>(
  url: string,
  fetchFn: typeof fetch = fetch,
  retryBaseDelayMs = RETRY_BASE_DELAY_MS,
): Promise<JsonFetchResult<T>> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= CHAMPION_MAX_RETRIES; attempt += 1) {
    let customDelayMs: number | undefined;

    try {
      const res = await fetchFn(url, {
        signal: AbortSignal.timeout(CHAMPION_FETCH_TIMEOUT_MS),
        headers: {
          Accept: "application/json",
          "User-Agent": "ptcgp-meta/1.0 (+https://ptcg-pocket-meta.vercel.app)",
        },
      });
      if (res.ok) {
        return {
          data: (await res.json()) as T,
          rateLimitRemaining: parseRateLimitRemaining(res.headers),
        };
      }

      if (res.status === 429) {
        const retryAfterMs = parseRetryAfterMs(res.headers);
        const err = new RateLimitError(
          `Champion fetch failed: ${res.status} ${res.statusText}`.trim(),
          retryAfterMs,
        );
        // Limitless enforces a 5-minute window (50 req / 300s). Don't hammer
        // retries when the reset window is longer than we can wait.
        if (
          (retryAfterMs != null && retryAfterMs > MAX_RETRY_WAIT_MS) ||
          attempt === CHAMPION_MAX_RETRIES
        ) {
          throw err;
        }
        customDelayMs = retryAfterMs;
        lastError = err;
      } else if (!isRetryableStatus(res.status)) {
        throw new NonRetryableHttpError(
          `Champion fetch failed: ${res.status} ${res.statusText}`.trim(),
          res.status,
        );
      } else {
        const err = new Error(
          `Champion fetch failed: ${res.status} ${res.statusText}`.trim(),
        );
        if (attempt === CHAMPION_MAX_RETRIES) {
          throw err;
        }
        lastError = err;
      }
    } catch (error) {
      if (error instanceof NonRetryableHttpError) {
        throw error;
      }
      if (
        error instanceof RateLimitError &&
        ((error.retryAfterMs != null &&
          error.retryAfterMs > MAX_RETRY_WAIT_MS) ||
          attempt === CHAMPION_MAX_RETRIES)
      ) {
        throw error;
      }
      lastError = error;
      if (attempt === CHAMPION_MAX_RETRIES) {
        throw error;
      }
    }

    const jitter = Math.random() * retryBaseDelayMs * 0.5;
    const delayMs =
      customDelayMs != null
        ? customDelayMs
        : retryBaseDelayMs * 2 ** attempt + jitter;
    await sleep(delayMs);
  }

  throw lastError;
}

export function isStandardTournament(tournament: TournamentSummary): boolean {
  if (!tournament.id) return false;
  const fmt = tournament.format?.trim().toUpperCase();
  return !fmt || fmt === "STANDARD";
}

export function standingDeckKey(player: StandingPlayer): string | undefined {
  const id = player.deck?.id?.trim();
  if (id) return id;
  const name = player.deck?.name?.trim();
  return name || undefined;
}

/**
 * Checks that a standings payload belongs to a completed single-deck tournament:
 * has a 1st-place finisher, is not a multi-deck event (`player.decks`), and has
 * identifiable deck entries.
 */
export function isCompletedSingleDeckStandings(
  standings: readonly StandingPlayer[],
): boolean {
  if (standings.length === 0) return false;

  let hasWinner = false;
  let singleDeckEntries = 0;
  let multiDeckEntries = 0;

  for (const player of standings) {
    if (player.placing === 1) hasWinner = true;
    if (standingDeckKey(player)) {
      singleDeckEntries += 1;
    } else if (player.decks && Object.keys(player.decks).length > 0) {
      multiDeckEntries += 1;
    }
  }

  if (!hasWinner) return false;
  if (singleDeckEntries === 0) return false;
  if (multiDeckEntries > singleDeckEntries) return false;
  return true;
}

export function emptyChampionTally(): ChampionTally {
  return {
    titles: 0,
    topFours: 0,
    topCuts: 0,
    sampleEntries: 0,
    expectedTitles: 0,
    expectedTopFours: 0,
  };
}

export function mergeChampionTallies(
  target: ChampionTally,
  source: ChampionTally,
): ChampionTally {
  const bestPlacing =
    target.bestPlacing != null && source.bestPlacing != null
      ? Math.min(target.bestPlacing, source.bestPlacing)
      : (target.bestPlacing ?? source.bestPlacing);

  const combinedFinishes = [
    ...(target.recentFinishes ?? []),
    ...(source.recentFinishes ?? []),
  ]
    .toSorted((a, b) => b.date.localeCompare(a.date) || a.placing - b.placing)
    .slice(0, MAX_RECENT_FINISHES);

  return {
    titles: target.titles + source.titles,
    topFours: target.topFours + source.topFours,
    topCuts: target.topCuts + source.topCuts,
    sampleEntries: target.sampleEntries + source.sampleEntries,
    expectedTitles: target.expectedTitles + source.expectedTitles,
    expectedTopFours: target.expectedTopFours + source.expectedTopFours,
    bestPlacing,
    recentFinishes: combinedFinishes.length > 0 ? combinedFinishes : undefined,
  };
}

export function tallyStandings(
  standings: readonly StandingPlayer[],
  byDeck: Map<string, ChampionTally>,
  tournament?: Pick<TournamentSummary, "id" | "name" | "date" | "players">,
): number {
  const fieldSize = Math.max(1, tournament?.players ?? 0, standings.length);
  const perEntryExpectedTitle = 1 / fieldSize;
  const perEntryExpectedTopFour =
    Math.min(CHAMPION_TOP_FOUR, fieldSize) / fieldSize;

  let tallied = 0;

  for (const player of standings) {
    const key = standingDeckKey(player);
    if (!key) continue;

    tallied += 1;
    const current = byDeck.get(key) ?? emptyChampionTally();
    current.sampleEntries += 1;
    current.expectedTitles += perEntryExpectedTitle;
    current.expectedTopFours += perEntryExpectedTopFour;

    const placing = player.placing;
    if (typeof placing === "number" && placing > 0) {
      if (current.bestPlacing == null || placing < current.bestPlacing) {
        current.bestPlacing = placing;
      }
      if (placing === 1) current.titles += 1;
      if (placing <= CHAMPION_TOP_FOUR) current.topFours += 1;
      if (placing <= CHAMPION_TOP_CUT) {
        current.topCuts += 1;
        if (tournament?.id) {
          const finishes = current.recentFinishes ?? [];
          if (finishes.length < MAX_RECENT_FINISHES) {
            finishes.push({
              tournamentId: tournament.id,
              tournamentName: tournament.name ?? "Limitless Tournament",
              date: tournament.date ?? "",
              players: fieldSize,
              placing,
            });
            current.recentFinishes = finishes;
          }
        }
      }
    }

    byDeck.set(key, current);
  }

  return tallied;
}

const ARCHETYPE_SET_SUFFIX_RE = /-([a-z]\d+[a-z]?)$/;
const LEADING_SET_SEGMENT_RE = /^[a-z]\d+[a-z]?-/;

/**
 * Maps a Limitless variant slug (e.g. `hydreigon-mega-absol-ex-b1` or
 * `miraidon-ex-b3a-magnezone-b1a`) to its combined archetype slug
 * (`hydreigon-b1` / `miraidon-ex-b3a`).
 */
export function matchArchetypeSlug(
  variantSlug: string,
  sortedArchetypeSlugs: readonly string[],
): string | undefined {
  for (const arch of sortedArchetypeSlugs) {
    if (variantSlug === arch) return arch;
  }
  for (const arch of sortedArchetypeSlugs) {
    if (variantSlug.startsWith(`${arch}-`)) return arch;
  }
  for (const arch of sortedArchetypeSlugs) {
    const match = arch.match(ARCHETYPE_SET_SUFFIX_RE);
    if (!match?.[1]) continue;
    const setCode = match[1];
    const base = arch.slice(0, -match[0].length);
    if (
      variantSlug.startsWith(`${base}-`) &&
      variantSlug.endsWith(`-${setCode}`)
    ) {
      const rest = variantSlug.slice(base.length + 1);
      if (!LEADING_SET_SEGMENT_RE.test(rest)) return arch;
    }
  }
  return undefined;
}

export function rollupTalliesToArchetypes(
  byVariantId: ReadonlyMap<string, ChampionTally>,
  archetypeSlugs: readonly string[],
): Map<string, ChampionTally> {
  const sorted = [...new Set(archetypeSlugs)].toSorted(
    (a, b) => b.length - a.length,
  );
  const rolled = new Map<string, ChampionTally>();

  for (const [variantSlug, tally] of byVariantId) {
    const arch = matchArchetypeSlug(variantSlug, sorted);
    if (!arch) continue;
    const existing = rolled.get(arch);
    rolled.set(arch, existing ? mergeChampionTallies(existing, tally) : tally);
  }

  return rolled;
}

type CompactStanding = {
  placing: number | null;
  deckKey: string;
};

type CachedStandingsRecord =
  | { status: "valid"; standings: CompactStanding[] }
  | { status: "skip" };

export function classifyStandingsForCache(
  standings: readonly StandingPlayer[],
): CachedStandingsRecord | null {
  if (standings.length === 0) return null;

  let hasWinner = false;
  let singleDeckEntries = 0;
  let multiDeckEntries = 0;
  const compact: CompactStanding[] = [];

  for (const player of standings) {
    if (player.placing === 1) hasWinner = true;
    const key = standingDeckKey(player);
    if (key) {
      singleDeckEntries += 1;
      compact.push({
        placing: typeof player.placing === "number" ? player.placing : null,
        deckKey: key,
      });
    } else if (player.decks && Object.keys(player.decks).length > 0) {
      multiDeckEntries += 1;
    }
  }

  // Unfinished events shouldn't be cached long-term because they may finish soon.
  if (!hasWinner) return null;

  // Completed multi-deck or deckless events will never become single-deck events,
  // so cache the skip decision to avoid re-fetching them on every refresh.
  if (singleDeckEntries === 0 || multiDeckEntries > singleDeckEntries) {
    return { status: "skip" };
  }

  return { status: "valid", standings: compact };
}

function hydrateCompactStandings(
  compact: readonly CompactStanding[],
): StandingPlayer[] {
  return compact.map(({ placing, deckKey }) => ({
    placing,
    deck: { id: deckKey },
  }));
}

const inFlightTournamentsList = new Map<
  string,
  Promise<JsonFetchResult<TournamentSummary[]>>
>();

const getCachedTournamentsList = unstable_cache(
  async (_hourBucket: string): Promise<TournamentSummary[]> => {
    const { data } =
      await fetchJsonWithRetry<TournamentSummary[]>(TOURNAMENTS_URL);
    return data;
  },
  ["ptcgp-tournaments-list-v1"],
  { revalidate: CHAMPION_REVALIDATE_SECONDS * 2 },
);

async function loadTournamentsList(
  hourBucket: string,
  options: {
    fetchFn?: typeof fetch;
    retryBaseDelayMs: number;
  },
): Promise<JsonFetchResult<TournamentSummary[]>> {
  if (options.fetchFn) {
    return fetchJsonWithRetry<TournamentSummary[]>(
      TOURNAMENTS_URL,
      options.fetchFn,
      options.retryBaseDelayMs,
    );
  }

  const existing = inFlightTournamentsList.get(hourBucket);
  if (existing) return existing;

  const promise = (async (): Promise<JsonFetchResult<TournamentSummary[]>> => {
    try {
      const data = await getCachedTournamentsList(hourBucket);
      return { data };
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes("incrementalCache missing")
      ) {
        return fetchJsonWithRetry<TournamentSummary[]>(
          TOURNAMENTS_URL,
          fetch,
          options.retryBaseDelayMs,
        );
      }
      throw error;
    }
  })().finally(() => {
    inFlightTournamentsList.delete(hourBucket);
  });

  inFlightTournamentsList.set(hourBucket, promise);
  return promise;
}

class AsyncSemaphore {
  private active = 0;
  private readonly queue: Array<() => void> = [];

  constructor(private readonly maxConcurrent: number) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      await new Promise<void>((resolve) => {
        this.queue.push(resolve);
      });
    }
    this.active += 1;
    try {
      return await task();
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    }
  }
}

const standingsHttpSemaphore = new AsyncSemaphore(CHAMPION_CONCURRENCY);
let standingsRateLimitedUntilMs = 0;

interface StandingsLookupResult {
  standings: StandingPlayer[] | null;
  rateLimitRemaining?: number;
}

const inFlightStandings = new Map<string, Promise<StandingsLookupResult>>();

const getCachedStandingsRecord = unstable_cache(
  async (tournamentId: string): Promise<CachedStandingsRecord> => {
    const { data } = await standingsHttpSemaphore.run(async () => {
      if (Date.now() < standingsRateLimitedUntilMs) {
        throw new RateLimitError(
          "Champion standings skipped during active rate-limit cooldown",
          standingsRateLimitedUntilMs - Date.now(),
        );
      }
      try {
        const result = await fetchJsonWithRetry<StandingPlayer[]>(
          STANDINGS_URL(tournamentId),
        );
        if (
          result.rateLimitRemaining != null &&
          result.rateLimitRemaining <= RATE_LIMIT_RESERVE
        ) {
          standingsRateLimitedUntilMs = Math.max(
            standingsRateLimitedUntilMs,
            Date.now() + 15_000,
          );
        }
        return result;
      } catch (error) {
        if (error instanceof RateLimitError) {
          const cooldownMs = Math.min(
            Math.max(error.retryAfterMs ?? 30_000, 10_000),
            300_000,
          );
          standingsRateLimitedUntilMs = Math.max(
            standingsRateLimitedUntilMs,
            Date.now() + cooldownMs,
          );
        }
        throw error;
      }
    });
    const classified = classifyStandingsForCache(data);
    if (!classified) {
      throw new UnfinishedTournamentError(tournamentId);
    }
    return classified;
  },
  ["ptcgp-standings-v1"],
  { revalidate: STANDINGS_CACHE_REVALIDATE_SECONDS },
);

async function loadTournamentStandings(
  tournamentId: string,
  options: {
    fetchFn?: typeof fetch;
    retryBaseDelayMs: number;
  },
): Promise<StandingsLookupResult> {
  // Custom fetch implementations (tests) bypass the shared Next.js cache.
  if (options.fetchFn) {
    const { data, rateLimitRemaining } = await fetchJsonWithRetry<
      StandingPlayer[]
    >(STANDINGS_URL(tournamentId), options.fetchFn, options.retryBaseDelayMs);
    return { standings: data, rateLimitRemaining };
  }

  const existing = inFlightStandings.get(tournamentId);
  if (existing) return existing;

  const promise = (async (): Promise<StandingsLookupResult> => {
    try {
      const record = await getCachedStandingsRecord(tournamentId);
      return {
        standings:
          record.status === "valid"
            ? hydrateCompactStandings(record.standings)
            : null,
      };
    } catch (error) {
      if (error instanceof UnfinishedTournamentError) {
        return { standings: null };
      }
      if (
        error instanceof Error &&
        error.message.includes("incrementalCache missing")
      ) {
        const { data, rateLimitRemaining } = await fetchJsonWithRetry<
          StandingPlayer[]
        >(STANDINGS_URL(tournamentId), fetch, options.retryBaseDelayMs);
        return { standings: data, rateLimitRemaining };
      }
      throw error;
    }
  })().finally(() => {
    inFlightStandings.delete(tournamentId);
  });

  inFlightStandings.set(tournamentId, promise);
  return promise;
}

export async function loadChampionSample(
  options: LoadChampionSampleOptions = {},
): Promise<ChampionSample> {
  const retryBaseDelayMs = options.retryBaseDelayMs ?? RETRY_BASE_DELAY_MS;
  const hourBucket =
    options.hourBucket ??
    String(Math.floor(Date.now() / (CHAMPION_REVALIDATE_SECONDS * 1000)));
  const deadlineMs =
    Date.now() + (options.totalBudgetMs ?? CHAMPION_TOTAL_BUDGET_MS);

  const { data: tournaments, rateLimitRemaining: listRemaining } =
    await loadTournamentsList(hourBucket, {
      fetchFn: options.fetchFn,
      retryBaseDelayMs,
    });

  const standard = tournaments.filter(isStandardTournament);
  const maxStandard = normalizeMaxStandardTournaments(
    options.maxStandardTournaments,
  );
  const inSetWindow =
    maxStandard != null ? standard.slice(0, maxStandard) : standard;

  const candidates = inSetWindow.filter(
    (t) => (t.players ?? 0) >= CHAMPION_MIN_PLAYERS,
  );

  if (candidates.length === 0) return emptySample();

  const byDeck = new Map<string, ChampionTally>();
  let used = 0;
  let fromDate: string | undefined;
  let toDate: string | undefined;

  let hitRateLimit = false;
  let hadFetchError = false;
  let quotaExhausted =
    listRemaining != null && listRemaining <= RATE_LIMIT_RESERVE;
  let rateLimitError: RateLimitError | undefined;

  // When reading through the shared Next.js cache, batch up to `needed` so
  // cached standings resolve in one round-trip while `standingsHttpSemaphore`
  // keeps actual Limitless HTTP requests bounded to CHAMPION_CONCURRENCY.
  // Custom fetchFn (tests) uses strict CHAMPION_CONCURRENCY batches.
  let cursor = 0;
  while (cursor < candidates.length && used < CHAMPION_SAMPLE_SIZE) {
    if (quotaExhausted) {
      console.warn(
        `Limitless rate-limit quota nearly exhausted; stopping after ${used} tournaments`,
      );
      break;
    }
    if (used > 0 && Date.now() >= deadlineMs) {
      console.warn(
        `Champion sample time budget reached; stopping after ${used} tournaments`,
      );
      break;
    }

    const needed = CHAMPION_SAMPLE_SIZE - used;
    const batchSize = options.fetchFn
      ? Math.min(CHAMPION_CONCURRENCY, needed)
      : needed;
    const batch = candidates.slice(cursor, cursor + batchSize);
    cursor += batch.length;

    const results = await Promise.all(
      batch.map(async (t) => {
        try {
          const { standings, rateLimitRemaining } =
            await loadTournamentStandings(t.id, {
              fetchFn: options.fetchFn,
              retryBaseDelayMs,
            });
          return {
            tournament: t,
            standings,
            rateLimitRemaining,
            rateLimited: undefined,
            failed: false,
          };
        } catch (error) {
          if (error instanceof RateLimitError) {
            return {
              tournament: t,
              standings: null,
              rateLimitRemaining: 0,
              rateLimited: error,
              failed: true,
            };
          }
          console.error("Champion standings fetch error:", t.id, error);
          return {
            tournament: t,
            standings: null,
            rateLimitRemaining: undefined,
            rateLimited: undefined,
            failed: true,
          };
        }
      }),
    );

    for (const {
      tournament,
      standings,
      rateLimitRemaining,
      rateLimited,
      failed,
    } of results) {
      if (failed) {
        hadFetchError = true;
      }
      if (rateLimited) {
        hitRateLimit = true;
        rateLimitError ??= rateLimited;
      }
      if (
        rateLimitRemaining != null &&
        rateLimitRemaining <= RATE_LIMIT_RESERVE
      ) {
        quotaExhausted = true;
      }
      if (used >= CHAMPION_SAMPLE_SIZE) break;
      if (!standings || !isCompletedSingleDeckStandings(standings)) continue;
      const tallied = tallyStandings(standings, byDeck, tournament);
      if (tallied === 0) continue;

      used += 1;
      if (tournament.date) {
        if (!toDate || tournament.date > toDate) toDate = tournament.date;
        if (!fromDate || tournament.date < fromDate) fromDate = tournament.date;
      }
    }

    if (hitRateLimit) {
      console.warn(
        `Champion standings rate-limited (429); stopping after ${used} tournaments`,
      );
      break;
    }
  }

  if ((hitRateLimit || quotaExhausted) && used === 0) {
    throw (
      rateLimitError ??
      new RateLimitError(
        "Champion standings rate-limited before collecting any tournaments",
      )
    );
  }

  if (hadFetchError && used === 0) {
    throw new Error(
      "Champion standings failed before collecting any tournaments",
    );
  }

  return {
    byDeck,
    tournaments: used,
    minPlayers: CHAMPION_MIN_PLAYERS,
    fromDate,
    toDate,
  };
}

interface SerializedChampionSample {
  byDeckEntries: Array<[string, ChampionTally]>;
  tournaments: number;
  minPlayers: number;
  fromDate?: string;
  toDate?: string;
}

const inFlightChampionSamples = new Map<string, Promise<ChampionSample>>();
const lastGoodChampionSamples = new Map<
  string,
  { sample: ChampionSample; savedAtMs: number }
>();

function rememberGoodChampionSample(key: string, sample: ChampionSample) {
  if (sample.tournaments <= 0) return;
  if (
    !lastGoodChampionSamples.has(key) &&
    lastGoodChampionSamples.size >= MAX_FALLBACK_ENTRIES
  ) {
    const oldestKey = lastGoodChampionSamples.keys().next().value;
    if (oldestKey !== undefined) lastGoodChampionSamples.delete(oldestKey);
  }
  lastGoodChampionSamples.set(key, { sample, savedAtMs: Date.now() });
}

function getFallbackChampionSample(key: string): ChampionSample | undefined {
  const entry = lastGoodChampionSamples.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.savedAtMs > FALLBACK_MAX_AGE_MS) {
    lastGoodChampionSamples.delete(key);
    return undefined;
  }
  return entry.sample;
}

const getCachedSerializedChampionSample = unstable_cache(
  async (
    maxStandardKey: string,
    hourBucket: string,
  ): Promise<SerializedChampionSample> => {
    const maxStandardTournaments = maxStandardKey
      ? Number(maxStandardKey)
      : undefined;
    const sample = await loadChampionSample({
      maxStandardTournaments,
      hourBucket,
    });
    return {
      byDeckEntries: [...sample.byDeck.entries()],
      tournaments: sample.tournaments,
      minPlayers: sample.minPlayers,
      fromDate: sample.fromDate,
      toDate: sample.toDate,
    };
  },
  ["ptcgp-champion-sample-v2"],
  { revalidate: CHAMPION_REVALIDATE_SECONDS * 2 },
);

/**
 * Loads the latest Standard champion sample with hourly bucketed Next.js
 * caching (shared across `combine=false` / `combine=true` / explicit default
 * set queries), in-process singleflight deduplication, and warm fallback.
 */
export async function getCachedChampionSample(
  options: Pick<
    LoadChampionSampleOptions,
    "maxStandardTournaments" | "hourBucket"
  > = {},
): Promise<ChampionSample> {
  const normalizedMax = normalizeMaxStandardTournaments(
    options.maxStandardTournaments,
  );
  const maxKey = normalizedMax != null ? String(normalizedMax) : "";
  const hourBucket =
    options.hourBucket ??
    String(Math.floor(Date.now() / (CHAMPION_REVALIDATE_SECONDS * 1000)));
  const flightKey = `${maxKey}|${hourBucket}`;

  const existing = inFlightChampionSamples.get(flightKey);
  if (existing) return existing;

  const promise = (async (): Promise<ChampionSample> => {
    try {
      const cached = await getCachedSerializedChampionSample(
        maxKey,
        hourBucket,
      );
      const sample: ChampionSample = {
        byDeck: new Map(cached.byDeckEntries),
        tournaments: cached.tournaments,
        minPlayers: cached.minPlayers,
        fromDate: cached.fromDate,
        toDate: cached.toDate,
      };
      rememberGoodChampionSample(maxKey, sample);
      return sample;
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes("incrementalCache missing")
      ) {
        const sample = await loadChampionSample({
          maxStandardTournaments: normalizedMax,
          hourBucket,
        });
        rememberGoodChampionSample(maxKey, sample);
        return sample;
      }
      const fallback = getFallbackChampionSample(maxKey);
      if (fallback) {
        console.warn(
          "Champion sample refresh failed; serving warm fallback sample:",
          error,
        );
        return fallback;
      }
      throw error;
    }
  })().finally(() => {
    inFlightChampionSamples.delete(flightKey);
  });

  inFlightChampionSamples.set(flightKey, promise);
  return promise;
}
