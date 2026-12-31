import { cache } from "react";
import * as cheerio from "cheerio";
import { unstable_cache } from "next/cache";
import {
  getCachedChampionSample,
  normalizeMaxStandardTournaments,
  parseRetryAfterMs,
  type ChampionSample,
  type ChampionSampleMeta,
  type RecentFinish,
} from "@/utils/champions";
import { enrichMetaRows, type DeckRole } from "@/utils/deckStats";
import { parseSetInfo } from "@/utils/utils";

const META_BASE_URL = "https://play.limitlesstcg.com/decks";
const FETCH_TIMEOUT_MS = 8_000;
const FETCH_MAX_RETRIES = 2;
const FETCH_RETRY_BASE_DELAY_MS = 400;
const FETCH_MAX_RETRY_WAIT_MS = 5_000;
const FALLBACK_MAX_AGE_MS = 86_400 * 1000;
const MAX_FALLBACK_ENTRIES = 24;
export const META_REVALIDATE_SECONDS = 3600;

export function getHourBucket(nowMs = Date.now()): string {
  return String(Math.floor(nowMs / (META_REVALIDATE_SECONDS * 1000)));
}

export type MetaFormat = "STANDARD" | "NOEX";

export interface MetaQueryOptions {
  set?: string;
  format?: MetaFormat;
  combine?: boolean;
  /** Whether to enrich rows with recent Standard champion/top-4 stats (default true). */
  includeChampions?: boolean;
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface ParsedMetaRow {
  deckId?: string;
  deck: string;
  deckUrl?: string;
  pokemonImages?: string[];
  count?: number;
  sharePercent?: number; // 0..100
  total?: number;
  wins?: number;
  losses?: number;
  ties?: number;
  winPercent?: number; // 0..100
  decisiveWinPercent?: number; // 0..100 (excluding ties)
  wilsonLowerPercent?: number;
  wilsonUpperPercent?: number;
  role?: DeckRole;
  titles?: number;
  topFours?: number;
  topCuts?: number;
  sampleEntries?: number;
  champPercent?: number;
  topFourPercent?: number;
  conversionPercent?: number;
  /** Actual top-4 finishes divided by field-size-adjusted expected top-4s (1.0 = average). */
  topFourIndex?: number;
  bestPlacing?: number;
  recentFinishes?: RecentFinish[];
}

export interface MetaPageData {
  rows: ParsedMetaRow[];
  set: string | undefined;
  setCode?: string;
  defaultSetCode?: string;
  format: MetaFormat;
  combine: boolean;
  availableSets: SelectOption[];
  availableFormats: SelectOption[];
  championSample?: ChampionSampleMeta;
  fetchedAt: string;
}

export type { ChampionSampleMeta };

type CheerioRoot = cheerio.CheerioAPI;

const SET_CODE_RE = /^[A-Za-z0-9_-]{1,16}$/;

const normalizeWhitespace = (s: string) => s.trim().replace(/\s+/g, " ");

export function sanitizeSetCode(raw?: string | null): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed || !SET_CODE_RE.test(trimmed)) return undefined;
  return trimmed;
}

export function sanitizeFormat(raw?: string | null): MetaFormat {
  return raw?.trim().toUpperCase() === "NOEX" ? "NOEX" : "STANDARD";
}

export function buildMetaUrl(options: MetaQueryOptions = {}): string {
  const url = new URL(META_BASE_URL);
  url.searchParams.set("game", "POCKET");
  if (options.format && options.format !== "STANDARD") {
    url.searchParams.set("format", options.format);
  }
  const setCode = sanitizeSetCode(options.set);
  if (setCode) {
    url.searchParams.set("set", setCode);
  }
  if (options.combine) {
    url.searchParams.set("combine", "true");
  }
  return url.toString();
}

export function extractDeckIdFromHref(
  href: string | undefined,
): string | undefined {
  if (!href) return undefined;
  try {
    const parsed = new URL(href, META_BASE_URL);
    const match = parsed.pathname.match(/^\/decks\/([^/]+)\/?$/);
    return match?.[1]?.trim() || undefined;
  } catch {
    return undefined;
  }
}

const attrToPercent = (raw: string, decimals: number): number | undefined => {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const f = parseFloat(trimmed.replace("%", ""));
  if (Number.isNaN(f)) return undefined;
  // Limitless emits 0..1 decimal ratios on data-share / data-winrate.
  // Keep percent pass-through if an explicit "%" or value > 1 is supplied.
  const pct = trimmed.includes("%") || f > 1 ? f : f * 100;
  return +pct.toFixed(decimals);
};

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const isRetryableHttpStatus = (status: number) =>
  status === 429 || status >= 500;

class NonRetryableFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NonRetryableFetchError";
  }
}

export const fetchHtml = async (
  url: string,
  options: {
    fetchFn?: (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => Promise<Response>;
    timeoutMs?: number;
    maxRetries?: number;
    retryBaseDelayMs?: number;
  } = {},
): Promise<string> => {
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? FETCH_MAX_RETRIES;
  const retryBaseDelayMs =
    options.retryBaseDelayMs ?? FETCH_RETRY_BASE_DELAY_MS;

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    let customDelayMs: number | undefined;

    try {
      const data = await fetchFn(url, {
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          "User-Agent": "ptcgp-meta/1.0 (+https://ptcg-pocket-meta.vercel.app)",
        },
      });
      if (data.ok) {
        return await data.text();
      }

      const message =
        `Failed to fetch meta data: ${data.status} ${data.statusText}`.trim();
      if (!isRetryableHttpStatus(data.status)) {
        throw new NonRetryableFetchError(message);
      }

      if (data.status === 429) {
        const retryAfterMs = parseRetryAfterMs(data.headers);
        if (retryAfterMs != null && retryAfterMs > FETCH_MAX_RETRY_WAIT_MS) {
          throw new NonRetryableFetchError(message);
        }
        customDelayMs = retryAfterMs;
      }

      const err = new Error(message);
      if (attempt === maxRetries) {
        throw err;
      }
      lastError = err;
    } catch (error) {
      if (error instanceof NonRetryableFetchError || attempt === maxRetries) {
        console.error("Crawler fetch error:", error);
        throw error;
      }
      lastError = error;
    }

    const jitter = Math.random() * retryBaseDelayMs * 0.5;
    const delayMs =
      customDelayMs != null
        ? customDelayMs
        : retryBaseDelayMs * 2 ** attempt + jitter;
    await sleep(delayMs);
  }

  console.error("Crawler fetch error:", lastError);
  throw lastError;
};

const findMetaTable = ($: CheerioRoot) => {
  const $tables = $("table").filter((_, el) => {
    const $el = $(el);
    const $ths = $el.find("thead th");
    const headers = ($ths.length ? $ths : $el.find("tr").first().children("th"))
      .map((__, th) => $(th).text().trim().toLowerCase())
      .get();
    return headers.some((h) => h.includes("deck"));
  });
  return $tables.first();
};

export const parseMeta = ($: CheerioRoot): ParsedMetaRow[] => {
  const $table = findMetaTable($);
  if ($table.length === 0) {
    console.warn("Crawler: No meta table found in HTML");
    return [];
  }

  const $headerCells = $table.find("thead th");
  const headers = (
    $headerCells.length
      ? $headerCells
      : $table.find("tr").first().children("th")
  )
    .map((_, el) => $(el).text().trim())
    .get();

  if (headers.length === 0) {
    console.warn("Crawler: No headers found in HTML");
    return [];
  }

  const findIndexBy = (needle: string) =>
    headers.findIndex((h) => h.toLowerCase().includes(needle.toLowerCase()));

  const deckIdx = findIndexBy("deck");
  const countIdx = findIndexBy("count");
  const shareIdx = findIndexBy("share");
  const scoreIdx = findIndexBy("score");
  const winIdx = findIndexBy("win");

  return $table
    .find("tbody tr")
    .filter((_, el) => $(el).children("td").length > 0)
    .get()
    .map((tr) => {
      const $tr = $(tr);
      const tds = $tr.find("td");

      const out: ParsedMetaRow = { deck: "" };

      const imgs = tds
        .find("img")
        .map((_, img) => $(img).attr("src") || "")
        .get()
        .filter(Boolean);
      if (imgs.length) out.pokemonImages = imgs;

      if (deckIdx >= 0) {
        const $deckCell = tds.eq(deckIdx);
        const $a = $deckCell.find("a");
        const deckName = ($a.text() || $deckCell.text()).trim();
        out.deck = deckName;
        const href = $a.attr("href");
        if (href) {
          out.deckUrl = new URL(href, META_BASE_URL).toString();
          out.deckId = extractDeckIdFromHref(href);
        }
      }

      if (countIdx >= 0) {
        const c = tds.eq(countIdx).text().trim();
        const n = parseInt(String(c).replace(/,/g, ""), 10);
        if (!Number.isNaN(n)) out.count = n;
      }

      const dataShare = $tr.attr("data-share");
      if (dataShare != null) {
        const pct = attrToPercent(dataShare, 4);
        if (pct != null) out.sharePercent = pct;
      } else if (shareIdx >= 0) {
        const s = tds.eq(shareIdx).text().trim();
        const pct = parseFloat(String(s).replace("%", ""));
        if (!Number.isNaN(pct)) {
          out.sharePercent = pct;
        }
      }

      if (scoreIdx >= 0) {
        const $scoreCell = tds.eq(scoreIdx);
        const $scoreA = $scoreCell.find("a");
        const scoreText = ($scoreA.text() || $scoreCell.text()).trim();
        if (scoreText) {
          const parts = scoreText.split("-").map((s) => s.trim());
          const wins = parseInt((parts[0] ?? "0").replace(/,/g, ""), 10) || 0;
          const losses = parseInt((parts[1] ?? "0").replace(/,/g, ""), 10) || 0;
          const ties = parseInt((parts[2] ?? "0").replace(/,/g, ""), 10) || 0;
          out.wins = wins;
          out.losses = losses;
          out.ties = ties;
          out.total = wins + losses + ties;
        }
      }

      // A deck with 0 recorded matches has no valid win rate; leave undefined
      // rather than showing a misleading 0.0% Tier 4 badge.
      const hasRecordedGames = out.total == null || out.total > 0;
      if (hasRecordedGames) {
        const dataWin = $tr.attr("data-winrate");
        if (dataWin != null) {
          const pct = attrToPercent(dataWin, 2);
          if (pct != null) out.winPercent = pct;
        } else if (winIdx >= 0) {
          const w = tds.eq(winIdx).text().trim();
          const pct = parseFloat(String(w).replace("%", ""));
          if (!Number.isNaN(pct)) {
            out.winPercent = pct;
          }
        }
      }

      return out;
    })
    .filter((o) => o.deck && o.deck.length);
};

export const parseAvailableSets = ($: CheerioRoot): SelectOption[] =>
  $("select#set option")
    .map((_, el) => {
      const $opt = $(el);
      const label = normalizeWhitespace($opt.text() || "");
      const code =
        $opt.attr("data-set")?.trim() ||
        sanitizeSetCode($opt.attr("value")) ||
        label.match(/^([A-Za-z]+\d+[a-z]?)\b/)?.[1];
      if (!code || !label) return null;
      return { value: code, label };
    })
    .get()
    .filter((opt): opt is SelectOption => opt !== null);

export const parseAvailableFormats = ($: CheerioRoot): SelectOption[] =>
  $("select#format option")
    .map((_, el) => {
      const $opt = $(el);
      const value = $opt.attr("value")?.trim().toUpperCase();
      const label = normalizeWhitespace($opt.text() || "");
      if (!value || !label) return null;
      return { value, label };
    })
    .get()
    .filter((opt): opt is SelectOption => opt !== null);

export const parseCurrentSet = ($: CheerioRoot): string | undefined => {
  const selectedText = normalizeWhitespace(
    $("select#set option:selected").text() || "",
  );
  const rawSetVal = $("select#set").val();
  const fromVal =
    typeof rawSetVal === "string"
      ? normalizeWhitespace(rawSetVal)
      : Array.isArray(rawSetVal)
        ? normalizeWhitespace(rawSetVal.join(" "))
        : "";
  const setName = selectedText || fromVal || undefined;

  const description = normalizeWhitespace(
    $(".container.content > p").text() ||
      $("table.meta").prevAll("p").first().text() ||
      "",
  );

  if (setName && description) return `${setName} (${description})`;
  if (setName) return setName;
  if (description) return description;
  return undefined;
};

export const parsePageHtml = (
  html: string,
): {
  rows: ParsedMetaRow[];
  set: string | undefined;
  setCode: string | undefined;
  defaultSetCode: string | undefined;
  availableSets: SelectOption[];
  availableFormats: SelectOption[];
} => {
  const $ = cheerio.load(html);
  const availableSets = parseAvailableSets($);
  const availableFormats = parseAvailableFormats($);
  const $selected = $("select#set option:selected");
  const selectedCode =
    $selected.attr("data-set")?.trim() ||
    sanitizeSetCode($selected.attr("value")) ||
    availableSets[0]?.value;
  return {
    rows: parseMeta($),
    set: parseCurrentSet($),
    setCode: selectedCode,
    defaultSetCode: availableSets[0]?.value,
    availableSets,
    availableFormats,
  };
};

interface ParsedMetaSnapshot {
  rows: ParsedMetaRow[];
  set: string | undefined;
  setCode: string | undefined;
  defaultSetCode: string | undefined;
  availableSets: SelectOption[];
  availableFormats: SelectOption[];
  fetchedAt: string;
}

async function fetchAndParseMeta(
  setCode: string | undefined,
  format: MetaFormat,
  combine: boolean,
): Promise<ParsedMetaSnapshot> {
  const url = buildMetaUrl({ set: setCode, format, combine });
  const rawHtml = await fetchHtml(url);
  const parsed = parsePageHtml(rawHtml);

  // Valid NOEX pages with 0 decks still include the set selector; reject only
  // completely broken / maintenance HTML so it is never cached for an hour.
  if (parsed.rows.length === 0 && parsed.availableSets.length === 0) {
    throw new Error("Limitless returned an empty meta page");
  }

  return {
    ...parsed,
    fetchedAt: new Date().toISOString(),
  };
}

const getCachedParsedMeta = unstable_cache(
  async (
    setKey: string,
    format: MetaFormat,
    combine: boolean,
    _hourBucket: string,
  ): Promise<ParsedMetaSnapshot> =>
    fetchAndParseMeta(setKey || undefined, format, combine),
  ["ptcgp-meta-html-v1"],
  { revalidate: META_REVALIDATE_SECONDS * 2 },
);

const getRequestHourBucket = cache(() => getHourBucket());

const inFlightParsedMeta = new Map<string, Promise<ParsedMetaSnapshot>>();
const lastGoodParsedMeta = new Map<
  string,
  { snapshot: ParsedMetaSnapshot; savedAtMs: number }
>();

function rememberGoodParsedMeta(
  scopeKey: string,
  snapshot: ParsedMetaSnapshot,
) {
  if (
    !lastGoodParsedMeta.has(scopeKey) &&
    lastGoodParsedMeta.size >= MAX_FALLBACK_ENTRIES
  ) {
    const oldestKey = lastGoodParsedMeta.keys().next().value;
    if (oldestKey !== undefined) lastGoodParsedMeta.delete(oldestKey);
  }
  lastGoodParsedMeta.set(scopeKey, { snapshot, savedAtMs: Date.now() });
}

function getFallbackParsedMeta(
  scopeKey: string,
): ParsedMetaSnapshot | undefined {
  const entry = lastGoodParsedMeta.get(scopeKey);
  if (!entry) return undefined;
  if (Date.now() - entry.savedAtMs > FALLBACK_MAX_AGE_MS) {
    lastGoodParsedMeta.delete(scopeKey);
    return undefined;
  }
  return entry.snapshot;
}

async function loadDeduplicatedParsedMeta(
  setKey: string,
  format: MetaFormat,
  combine: boolean,
  hourBucket: string,
): Promise<ParsedMetaSnapshot> {
  const scopeKey = `${setKey}|${format}|${combine ? "1" : "0"}`;
  const flightKey = `${scopeKey}|${hourBucket}`;
  const existing = inFlightParsedMeta.get(flightKey);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const snapshot = await getCachedParsedMeta(
        setKey,
        format,
        combine,
        hourBucket,
      );
      rememberGoodParsedMeta(scopeKey, snapshot);
      return snapshot;
    } catch (error) {
      // Outside the Next.js incremental cache runtime (e.g. CLI/test invocations),
      // fall back to direct execution rather than failing on missing cache context.
      if (
        error instanceof Error &&
        error.message.includes("incrementalCache missing")
      ) {
        const snapshot = await fetchAndParseMeta(
          setKey || undefined,
          format,
          combine,
        );
        rememberGoodParsedMeta(scopeKey, snapshot);
        return snapshot;
      }
      const fallback = getFallbackParsedMeta(scopeKey);
      if (fallback) {
        console.warn(
          "Meta HTML refresh failed; serving warm fallback snapshot:",
          error,
        );
        return fallback;
      }
      throw error;
    }
  })().finally(() => {
    inFlightParsedMeta.delete(flightKey);
  });

  inFlightParsedMeta.set(flightKey, promise);
  return promise;
}

const loadRequestPageData = cache(
  async (
    setKey: string,
    format: MetaFormat,
    combine: boolean,
    includeChampions: boolean,
    hourBucket: string,
  ): Promise<MetaPageData> => {
    const canSpeculateChampions =
      includeChampions && format === "STANDARD" && !setKey;

    let parsed: ParsedMetaSnapshot;
    let championSampleData: ChampionSample | null = null;

    if (canSpeculateChampions) {
      // Fetch HTML and the latest Standard champion sample in parallel to avoid
      // a serial waterfall on cold hourly refreshes.
      const [parsedResult, speculativeChampions] = await Promise.all([
        loadDeduplicatedParsedMeta(setKey, format, combine, hourBucket),
        getCachedChampionSample({ hourBucket }).catch((error) => {
          console.error("Champion sample error:", error);
          return null;
        }),
      ]);
      parsed = parsedResult;

      const setInfo = parseSetInfo(parsed.set);
      const cappedMax = normalizeMaxStandardTournaments(setInfo?.tournaments);
      if (cappedMax != null) {
        // Early in a brand-new set (< 60 tournaments), re-slice using the
        // already-cached tournaments list and standings.
        championSampleData = await getCachedChampionSample({
          maxStandardTournaments: cappedMax,
          hourBucket,
        }).catch((error) => {
          console.error("Champion sample error:", error);
          return speculativeChampions;
        });
      } else {
        championSampleData = speculativeChampions;
      }
    } else {
      parsed = await loadDeduplicatedParsedMeta(
        setKey,
        format,
        combine,
        hourBucket,
      );

      const isLatestStandard =
        includeChampions &&
        format === "STANDARD" &&
        (!setKey ||
          !parsed.defaultSetCode ||
          setKey.toUpperCase() === parsed.defaultSetCode.toUpperCase());

      if (isLatestStandard) {
        const setInfo = parseSetInfo(parsed.set);
        championSampleData = await getCachedChampionSample({
          maxStandardTournaments: setInfo?.tournaments,
          hourBucket,
        }).catch((error) => {
          console.error("Champion sample error:", error);
          return null;
        });
      }
    }

    const championByDeck =
      championSampleData && championSampleData.tournaments > 0
        ? championSampleData.byDeck
        : undefined;
    const championSample: ChampionSampleMeta | undefined =
      championSampleData && championSampleData.tournaments > 0
        ? {
            tournaments: championSampleData.tournaments,
            minPlayers: championSampleData.minPlayers,
            fromDate: championSampleData.fromDate,
            toDate: championSampleData.toDate,
          }
        : undefined;

    return {
      rows: enrichMetaRows(parsed.rows, championByDeck, { combine }),
      set: parsed.set,
      setCode: parsed.setCode,
      defaultSetCode: parsed.defaultSetCode,
      format,
      combine,
      availableSets: parsed.availableSets,
      availableFormats: parsed.availableFormats,
      championSample,
      fetchedAt: parsed.fetchedAt,
    };
  },
);

export const getPageData = async (
  options: MetaQueryOptions = {},
): Promise<MetaPageData> => {
  const setCode = sanitizeSetCode(options.set);
  const format = sanitizeFormat(options.format);
  const combine = Boolean(options.combine);
  const includeChampions = options.includeChampions ?? true;

  return loadRequestPageData(
    setCode ?? "",
    format,
    combine,
    includeChampions,
    getRequestHourBucket(),
  );
};
