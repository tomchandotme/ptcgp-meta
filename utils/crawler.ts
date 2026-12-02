import * as cheerio from "cheerio";
import { loadChampionSample, type ChampionSampleMeta } from "@/utils/champions";
import { enrichMetaRows, type DeckRole } from "@/utils/deckStats";

const META_SITE_URL = "https://play.limitlesstcg.com/decks?game=POCKET";
const FETCH_TIMEOUT_MS = 15_000;

const fetchHtml = async () => {
  try {
    const data = await fetch(META_SITE_URL, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!data.ok) {
      throw new Error(`Failed to fetch meta data: ${data.statusText}`);
    }
    return await data.text();
  } catch (error) {
    console.error("Crawler fetch error:", error);
    throw error;
  }
};

export interface ParsedMetaRow {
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
  wilsonLowerPercent?: number;
  role?: DeckRole;
  titles?: number;
  topFours?: number;
  topCuts?: number;
  sampleEntries?: number;
  champPercent?: number;
  topFourPercent?: number;
  conversionPercent?: number;
}

export type { ChampionSampleMeta };

type CheerioRoot = cheerio.CheerioAPI;

const normalizeWhitespace = (s: string) => s.trim().replace(/\s+/g, " ");

const attrToPercent = (raw: string, decimals: number): number | undefined => {
  const f = parseFloat(raw);
  if (Number.isNaN(f)) return undefined;
  const pct = f > 1 ? f : f * 100;
  return +pct.toFixed(decimals);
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
        if (href) out.deckUrl = new URL(href, META_SITE_URL).toString();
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

      return out;
    })
    .filter((o) => o.deck && o.deck.length);
};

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
): { rows: ParsedMetaRow[]; set: string | undefined } => {
  const $ = cheerio.load(html);
  return {
    rows: parseMeta($),
    set: parseCurrentSet($),
  };
};

export const getPageData = async (): Promise<{
  rows: ParsedMetaRow[];
  set: string | undefined;
  championSample?: ChampionSampleMeta;
}> => {
  const [rawHtml, championSampleData] = await Promise.all([
    fetchHtml(),
    loadChampionSample().catch((error) => {
      console.error("Champion sample error:", error);
      return null;
    }),
  ]);

  const parsed = parsePageHtml(rawHtml);
  const championByDeck =
    championSampleData && championSampleData.tournaments > 0
      ? championSampleData.byDeck
      : undefined;
  const championSample =
    championSampleData && championSampleData.tournaments > 0
      ? {
          tournaments: championSampleData.tournaments,
          minPlayers: championSampleData.minPlayers,
        }
      : undefined;

  return {
    rows: enrichMetaRows(parsed.rows, championByDeck),
    set: parsed.set,
    championSample,
  };
};
