import { describe, expect, test } from "bun:test";
import {
  buildMetaUrl,
  extractDeckIdFromHref,
  fetchHtml,
  isSnapshotStale,
  META_REVALIDATE_SECONDS,
  parseAvailableFormats,
  parseAvailableSets,
  parseCurrentSet,
  parseMeta,
  parsePageHtml,
  sanitizeFormat,
  sanitizeSetCode,
} from "./crawler";
import * as cheerio from "cheerio";

const FIXTURE_HTML = `
<!DOCTYPE html>
<html>
<body>
  <div class="container content">
    <p>Last 14 days · Standard format</p>
    <select id="format">
      <option value="STANDARD" selected>Standard</option>
      <option value="NOEX">NOEX</option>
    </select>
    <select id="set">
      <option value="A4a" data-set="A4a" selected>Wisdom of Sea and Sky</option>
      <option value="A4" data-set="A4">A4 - Earlier Set</option>
    </select>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Deck</th>
          <th>Count</th>
          <th>Share</th>
          <th>Score</th>
          <th>Win %</th>
        </tr>
      </thead>
      <tbody>
        <tr data-share="0.1234" data-winrate="0.556">
          <td>1</td>
          <td>
            <img src="https://r2.limitlesstcg.net/pokemon/gen9/miraidon.png" />
            <a href="/decks/miraidon">Miraidon ex</a>
          </td>
          <td>42</td>
          <td>12.34%</td>
          <td><a href="/decks/miraidon/matchups">20-10-2</a></td>
          <td>55.6%</td>
        </tr>
        <tr>
          <td>2</td>
          <td>
            <a href="/decks/palkia">Palkia ex Dialga ex</a>
          </td>
          <td>1,234</td>
          <td>8.5%</td>
          <td>5-5-0</td>
          <td>50%</td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>
`;

describe("parseMeta", () => {
  test("parses data attributes, deckId slug, score total, and deck urls", () => {
    const $ = cheerio.load(FIXTURE_HTML);
    const rows = parseMeta($);

    expect(rows).toHaveLength(2);

    expect(rows[0]).toEqual({
      deckId: "miraidon",
      deck: "Miraidon ex",
      deckUrl: "https://play.limitlesstcg.com/decks/miraidon",
      pokemonImages: ["https://r2.limitlesstcg.net/pokemon/gen9/miraidon.png"],
      count: 42,
      sharePercent: 12.34,
      wins: 20,
      losses: 10,
      ties: 2,
      total: 32,
      winPercent: 55.6,
    });

    expect(rows[1]).toMatchObject({
      deckId: "palkia",
      deck: "Palkia ex Dialga ex",
      deckUrl: "https://play.limitlesstcg.com/decks/palkia",
      count: 1234,
      sharePercent: 8.5,
      wins: 5,
      losses: 5,
      ties: 0,
      total: 10,
      winPercent: 50,
    });
    expect(rows[1]?.pokemonImages).toBeUndefined();
  });

  test("returns empty array when headers are missing", () => {
    const $ = cheerio.load("<table><tbody><tr><td>x</td></tr></tbody></table>");
    expect(parseMeta($)).toEqual([]);
  });

  test("scopes to the meta table when other tables exist", () => {
    const html = `
      <table><tr><th>Other</th></tr><tbody><tr><td>noise</td></tr></tbody></table>
      ${FIXTURE_HTML}
    `;
    const $ = cheerio.load(html);
    const rows = parseMeta($);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.deck).toBe("Miraidon ex");
  });

  test("treats data-share / data-winrate values > 1 as already percent", () => {
    const html = `
      <table>
        <thead><tr><th>Deck</th><th>Share</th><th>Win %</th></tr></thead>
        <tbody>
          <tr data-share="12.34" data-winrate="55.6">
            <td><a href="/decks/x">Test Deck</a></td>
            <td>12.34%</td>
            <td>55.6%</td>
          </tr>
        </tbody>
      </table>
    `;
    const $ = cheerio.load(html);
    const rows = parseMeta($);
    expect(rows[0]?.sharePercent).toBe(12.34);
    expect(rows[0]?.winPercent).toBe(55.6);
  });

  test("leaves winPercent undefined for zero-game rows", () => {
    const html = `
      <table>
        <thead><tr><th>Deck</th><th>Count</th><th>Score</th><th>Win %</th></tr></thead>
        <tbody>
          <tr data-share="0.0005" data-winrate="0">
            <td><a href="/decks/zero-deck?game=POCKET">Zero Games Deck</a></td>
            <td>1</td>
            <td>0 - 0 - 0</td>
            <td>0.00%</td>
          </tr>
        </tbody>
      </table>
    `;
    const $ = cheerio.load(html);
    const rows = parseMeta($);
    expect(rows[0]?.total).toBe(0);
    expect(rows[0]?.winPercent).toBeUndefined();
    expect(rows[0]?.deckId).toBe("zero-deck");
  });

  test("parses Limitless-style table without thead/tbody wrappers", () => {
    const html = `
      <table class="meta">
        <tr><th></th><th>Deck</th><th>Count</th><th>Share</th><th>Score</th><th>Win %</th></tr>
        <tr data-share="0.0656" data-winrate="0.4927">
          <td>1</td>
          <td><a href="/decks/hydreigon">Hydreigon</a></td>
          <td>77</td>
          <td>6.6%</td>
          <td>200-210-0</td>
          <td>49.3%</td>
        </tr>
      </table>
    `;
    const $ = cheerio.load(html);
    const rows = parseMeta($);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      deckId: "hydreigon",
      deck: "Hydreigon",
      count: 77,
      sharePercent: 6.56,
      wins: 200,
      losses: 210,
      ties: 0,
      total: 410,
      winPercent: 49.27,
    });
  });

  test("parses spaced Limitless scores into wins, losses, and ties", () => {
    const html = `
      <table>
        <thead><tr><th>Deck</th><th>Score</th></tr></thead>
        <tbody>
          <tr>
            <td>Mega Charizard Y ex Entei ex</td>
            <td><a href="/matchups">4,221 - 3,988 - 169</a></td>
          </tr>
        </tbody>
      </table>
    `;
    const $ = cheerio.load(html);
    const rows = parseMeta($);
    expect(rows[0]).toMatchObject({
      wins: 4221,
      losses: 3988,
      ties: 169,
      total: 8378,
    });
  });
});

describe("parseCurrentSet & selectors", () => {
  test("prefers selected option text over value", () => {
    const $ = cheerio.load(FIXTURE_HTML);
    expect(parseCurrentSet($)).toBe(
      "Wisdom of Sea and Sky (Last 14 days · Standard format)",
    );
  });

  test("reads option text when value attribute is omitted", () => {
    const html = `
      <p>12 tournaments, 1174 players</p>
      <select id="set"><option data-set="B4" selected>B4 -  Ruler of the Skies</option></select>
      <table class="meta"><tr><th>Deck</th></tr></table>
    `;
    const $ = cheerio.load(html);
    expect(parseCurrentSet($)).toBe(
      "B4 - Ruler of the Skies (12 tournaments, 1174 players)",
    );
  });

  test("parses available sets and formats", () => {
    const $ = cheerio.load(FIXTURE_HTML);
    expect(parseAvailableSets($)).toEqual([
      { value: "A4a", label: "Wisdom of Sea and Sky" },
      { value: "A4", label: "A4 - Earlier Set" },
    ]);
    expect(parseAvailableFormats($)).toEqual([
      { value: "STANDARD", label: "Standard" },
      { value: "NOEX", label: "NOEX" },
    ]);
  });
});

describe("URL & slug helpers", () => {
  test("extracts canonical deckId from Limitless hrefs", () => {
    expect(
      extractDeckIdFromHref(
        "/decks/miraidon-ex-b3a-magnezone-b1a?game=POCKET&format=standard&set=C2",
      ),
    ).toBe("miraidon-ex-b3a-magnezone-b1a");
    expect(extractDeckIdFromHref(undefined)).toBeUndefined();
  });

  test("builds sanitized Limitless query URLs", () => {
    expect(buildMetaUrl()).toBe(
      "https://play.limitlesstcg.com/decks?game=POCKET",
    );
    expect(buildMetaUrl({ set: "C1", format: "NOEX", combine: true })).toBe(
      "https://play.limitlesstcg.com/decks?game=POCKET&format=NOEX&set=C1&combine=true",
    );
    expect(sanitizeSetCode("C2;drop")).toBeUndefined();
    expect(sanitizeFormat("noex")).toBe("NOEX");
    expect(sanitizeFormat("anything")).toBe("STANDARD");
  });
});

describe("parsePageHtml", () => {
  test("returns rows, set metadata, and select options together", () => {
    const parsed = parsePageHtml(FIXTURE_HTML);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.set).toContain("Wisdom of Sea and Sky");
    expect(parsed.setCode).toBe("A4a");
    expect(parsed.defaultSetCode).toBe("A4a");
    expect(parsed.availableSets).toHaveLength(2);
    expect(parsed.availableFormats).toHaveLength(2);
  });
});

describe("fetchHtml", () => {
  test("retries transient timeout and 5xx errors before succeeding", async () => {
    let attempts = 0;
    const mockFetch = async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new DOMException(
          "The operation was aborted due to timeout",
          "TimeoutError",
        );
      }
      if (attempts === 2) {
        return new Response("Service Unavailable", { status: 503 });
      }
      return new Response("<html>ok</html>", { status: 200 });
    };

    const html = await fetchHtml("https://play.limitlesstcg.com/decks", {
      fetchFn: mockFetch,
      retryBaseDelayMs: 1,
    });

    expect(html).toBe("<html>ok</html>");
    expect(attempts).toBe(3);
  });

  test("does not retry non-retryable 404 or long-window 429 responses", async () => {
    let attempts404 = 0;
    const mock404 = async () => {
      attempts404 += 1;
      return new Response("Not Found", { status: 404 });
    };

    await expect(
      fetchHtml("https://play.limitlesstcg.com/decks", {
        fetchFn: mock404,
        retryBaseDelayMs: 1,
      }),
    ).rejects.toThrow("404");
    expect(attempts404).toBe(1);

    let attempts429 = 0;
    const mock429 = async () => {
      attempts429 += 1;
      return new Response("Too Many Requests", {
        status: 429,
        headers: { ratelimit: '"50-in-5min"; r=0; t=240' },
      });
    };

    await expect(
      fetchHtml("https://play.limitlesstcg.com/decks", {
        fetchFn: mock429,
        retryBaseDelayMs: 1,
      }),
    ).rejects.toThrow("429");
    expect(attempts429).toBe(1);
  });
});

describe("isSnapshotStale", () => {
  test("returns true once fetchedAt age reaches META_REVALIDATE_SECONDS", () => {
    const baseMs = Date.parse("2026-12-28T10:00:00.000Z");
    const revalidateMs = META_REVALIDATE_SECONDS * 1000;

    expect(
      isSnapshotStale("2026-12-28T10:00:00.000Z", baseMs + revalidateMs - 1),
    ).toBe(false);
    expect(
      isSnapshotStale("2026-12-28T10:00:00.000Z", baseMs + revalidateMs),
    ).toBe(true);
    expect(
      isSnapshotStale("2026-12-27T06:32:00.000Z", baseMs + revalidateMs),
    ).toBe(true);
  });

  test("returns false for missing or invalid timestamps", () => {
    expect(isSnapshotStale(undefined, Date.now())).toBe(false);
    expect(isSnapshotStale("not-a-date", Date.now())).toBe(false);
  });
});
