import { describe, expect, test } from "bun:test";
import {
  classifyStandingsForCache,
  isCompletedSingleDeckStandings,
  isStandardTournament,
  loadChampionSample,
  matchArchetypeSlug,
  normalizeMaxStandardTournaments,
  parseRateLimitRemaining,
  parseRetryAfterMs,
  RateLimitError,
  rollupTalliesToArchetypes,
  tallyStandings,
  TOURNAMENTS_LIMIT,
  type ChampionTally,
  type StandingPlayer,
} from "./champions";

describe("tallyStandings", () => {
  test("keys by canonical deck.id when present so duplicate names never collide", () => {
    const byDeck = new Map<string, ChampionTally>();
    const count = tallyStandings(
      [
        {
          placing: 1,
          deck: {
            id: "miraidon-ex-b3a-magnezone-b1a",
            name: "Miraidon ex Magnezone",
          },
        },
        {
          placing: 12,
          deck: {
            id: "miraidon-ex-b3a-magnezone-a2",
            name: "Miraidon ex Magnezone",
          },
        },
      ],
      byDeck,
      {
        id: "t1",
        name: "Major",
        date: "2026-12-20T00:00:00.000Z",
        players: 100,
      },
    );

    expect(count).toBe(2);
    expect(byDeck.get("miraidon-ex-b3a-magnezone-b1a")).toMatchObject({
      titles: 1,
      topFours: 1,
      topCuts: 1,
      sampleEntries: 1,
      bestPlacing: 1,
    });
    expect(
      byDeck.get("miraidon-ex-b3a-magnezone-b1a")?.expectedTopFours,
    ).toBeCloseTo(0.04, 4);
    expect(byDeck.get("miraidon-ex-b3a-magnezone-a2")).toMatchObject({
      titles: 0,
      topFours: 0,
      topCuts: 0,
      sampleEntries: 1,
      bestPlacing: 12,
    });
  });

  test("falls back to deck name when deck.id is absent", () => {
    const byDeck = new Map<string, ChampionTally>();
    tallyStandings(
      [
        { placing: 1, deck: { name: "Hoopa ex Mega Absol ex" } },
        { placing: 2, deck: { name: "Suicune ex Baxcalibur" } },
        { placing: 8, deck: { name: "Hoopa ex Mega Absol ex" } },
        { placing: 9, deck: { name: "Hoopa ex Mega Absol ex" } },
        { placing: 1, deck: { name: "  Entei ex Charizard  " } },
        { placing: 3, deck: null },
        { placing: 4 },
      ],
      byDeck,
    );

    expect(byDeck.get("Hoopa ex Mega Absol ex")).toMatchObject({
      titles: 1,
      topFours: 1,
      topCuts: 2,
      sampleEntries: 3,
      bestPlacing: 1,
    });
    expect(byDeck.get("Suicune ex Baxcalibur")).toMatchObject({
      titles: 0,
      topFours: 1,
      topCuts: 1,
      sampleEntries: 1,
      bestPlacing: 2,
    });
    expect(byDeck.get("Entei ex Charizard")).toMatchObject({
      titles: 1,
      topFours: 1,
      topCuts: 1,
      sampleEntries: 1,
      bestPlacing: 1,
    });
    expect(byDeck.size).toBe(3);
  });

  test("records recent top-8 finishes when tournament metadata is supplied", () => {
    const byDeck = new Map<string, ChampionTally>();
    tallyStandings(
      [
        { placing: 1, deck: { id: "deck-a", name: "Deck A" } },
        { placing: 9, deck: { id: "deck-a", name: "Deck A" } },
      ],
      byDeck,
      {
        id: "tourney-1",
        name: "Weekly #1",
        date: "2026-12-22T00:00:00Z",
        players: 64,
      },
    );

    expect(byDeck.get("deck-a")?.recentFinishes).toEqual([
      {
        tournamentId: "tourney-1",
        tournamentName: "Weekly #1",
        date: "2026-12-22T00:00:00Z",
        players: 64,
        placing: 1,
      },
    ]);
  });
});

describe("tournament & standings filtering", () => {
  test("accepts Standard (null or STANDARD) and rejects CUSTOM/NOEX", () => {
    expect(isStandardTournament({ id: "1", format: null })).toBe(true);
    expect(isStandardTournament({ id: "2", format: "STANDARD" })).toBe(true);
    expect(isStandardTournament({ id: "3", format: "CUSTOM" })).toBe(false);
    expect(isStandardTournament({ id: "4", format: "NOEX" })).toBe(false);
  });

  test("rejects multi-deck and unfinished standings payloads", () => {
    const unfinished: StandingPlayer[] = [
      { placing: null, deck: { id: "a", name: "A" } },
      { placing: 2, deck: { id: "b", name: "B" } },
    ];
    const multiDeck: StandingPlayer[] = [
      {
        placing: 1,
        decks: {
          "1": { id: "a", name: "A" },
          "2": { id: "b", name: "B" },
        },
      },
    ];
    const valid: StandingPlayer[] = [
      { placing: 1, deck: { id: "a", name: "A" } },
      { placing: 2, deck: { id: "b", name: "B" } },
    ];

    expect(isCompletedSingleDeckStandings(unfinished)).toBe(false);
    expect(isCompletedSingleDeckStandings(multiDeck)).toBe(false);
    expect(isCompletedSingleDeckStandings(valid)).toBe(true);
  });
});

describe("archetype slug rollup", () => {
  test("matches both explicit-set prefix and shared-set suffix variants", () => {
    const archs = ["miraidon-ex-b3a", "hydreigon-b1", "lugia-ex-c2"].toSorted(
      (a, b) => b.length - a.length,
    );
    expect(matchArchetypeSlug("miraidon-ex-b3a-magnezone-b1a", archs)).toBe(
      "miraidon-ex-b3a",
    );
    expect(matchArchetypeSlug("hydreigon-mega-absol-ex-b1", archs)).toBe(
      "hydreigon-b1",
    );
    expect(matchArchetypeSlug("lugia-ex-piplup-ex-c2", archs)).toBe(
      "lugia-ex-c2",
    );
    expect(matchArchetypeSlug("miraidon-ex-b3a", archs)).toBe(
      "miraidon-ex-b3a",
    );
  });

  test("rolls variant tallies into combined archetype totals", () => {
    const byVariant = new Map<string, ChampionTally>([
      [
        "hydreigon-mega-absol-ex-b1",
        {
          titles: 1,
          topFours: 2,
          topCuts: 3,
          sampleEntries: 10,
          expectedTitles: 0.2,
          expectedTopFours: 0.8,
          bestPlacing: 1,
        },
      ],
      [
        "hydreigon-b1-mega-sableye-ex-b3b",
        {
          titles: 0,
          topFours: 1,
          topCuts: 2,
          sampleEntries: 5,
          expectedTitles: 0.1,
          expectedTopFours: 0.4,
          bestPlacing: 3,
        },
      ],
    ]);

    const rolled = rollupTalliesToArchetypes(byVariant, ["hydreigon-b1"]);
    expect(rolled.get("hydreigon-b1")).toMatchObject({
      titles: 1,
      topFours: 3,
      topCuts: 5,
      sampleEntries: 15,
      bestPlacing: 1,
    });
  });
});

describe("loadChampionSample integration", () => {
  test("excludes CUSTOM & multi-deck events, respects set window, retries 429, and backfills", async () => {
    let t2Attempts = 0;
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/tournaments?")) {
        return new Response(
          JSON.stringify([
            {
              id: "t-custom",
              format: "CUSTOM",
              players: 120,
              date: "2026-12-24T00:00:00Z",
            },
            {
              id: "t-multi",
              format: null,
              players: 80,
              date: "2026-12-23T00:00:00Z",
            },
            {
              id: "t-retry",
              format: null,
              players: 64,
              date: "2026-12-22T00:00:00Z",
              name: "Retried Open",
            },
            {
              id: "t-ok",
              format: null,
              players: 50,
              date: "2026-12-21T00:00:00Z",
              name: "Clean Open",
            },
            {
              id: "t-old-set",
              format: null,
              players: 100,
              date: "2026-12-10T00:00:00Z",
              name: "Old Set",
            },
          ]),
          { status: 200 },
        );
      }
      if (url.includes("/t-multi/standings")) {
        return new Response(
          JSON.stringify([
            { placing: 1, decks: { "1": { id: "x", name: "X" } } },
          ]),
          { status: 200 },
        );
      }
      if (url.includes("/t-retry/standings")) {
        t2Attempts += 1;
        if (t2Attempts === 1) {
          return new Response("Too Many Requests", { status: 429 });
        }
        return new Response(
          JSON.stringify([
            { placing: 1, deck: { id: "deck-1", name: "Deck 1" } },
          ]),
          { status: 200 },
        );
      }
      if (url.includes("/t-ok/standings")) {
        return new Response(
          JSON.stringify([
            { placing: 1, deck: { id: "deck-1", name: "Deck 1" } },
          ]),
          { status: 200 },
        );
      }
      return new Response("Unexpected", { status: 500 });
    }) as typeof fetch;

    // maxStandardTournaments = 3 excludes "t-old-set" (the 4th Standard event)
    const sample = await loadChampionSample({
      maxStandardTournaments: 3,
      fetchFn: mockFetch,
      retryBaseDelayMs: 1,
    });

    expect(t2Attempts).toBe(2);
    expect(sample.tournaments).toBe(2);
    expect(sample.byDeck.get("deck-1")?.titles).toBe(2);
    expect(sample.fromDate).toBe("2026-12-21T00:00:00Z");
    expect(sample.toDate).toBe("2026-12-22T00:00:00Z");
  });

  test("parses Retry-After and IETF ratelimit reset headers", () => {
    expect(parseRetryAfterMs(new Headers({ "retry-after": "12" }))).toBe(
      12_000,
    );
    expect(
      parseRetryAfterMs(new Headers({ ratelimit: '"50-in-5min"; r=0; t=212' })),
    ).toBe(212_000);
    expect(parseRetryAfterMs(new Headers())).toBeUndefined();
  });

  test("stops immediately on long-window 429 instead of hammering remaining candidates", async () => {
    const requestedStandings: string[] = [];
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/tournaments?")) {
        return new Response(
          JSON.stringify(
            Array.from({ length: 10 }, (_, idx) => ({
              id: `t-${idx}`,
              format: null,
              players: 64,
              date: `2026-12-${String(20 - idx).padStart(2, "0")}T00:00:00Z`,
            })),
          ),
          { status: 200 },
        );
      }
      requestedStandings.push(url);
      return new Response("Too Many Requests", {
        status: 429,
        headers: { ratelimit: '"50-in-5min"; r=0; t=212' },
      });
    }) as typeof fetch;

    await expect(
      loadChampionSample({
        fetchFn: mockFetch,
        retryBaseDelayMs: 1,
      }),
    ).rejects.toBeInstanceOf(RateLimitError);

    // Only the first batch (3 concurrent requests) should be attempted,
    // with zero retries and zero subsequent batches.
    expect(requestedStandings).toHaveLength(3);
  });

  test("keeps partial sample and stops further batches when 429 hits mid-run", async () => {
    const requestedStandings: string[] = [];
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/tournaments?")) {
        return new Response(
          JSON.stringify(
            Array.from({ length: 9 }, (_, idx) => ({
              id: `t-${idx}`,
              format: null,
              players: 64,
              date: `2026-12-${String(20 - idx).padStart(2, "0")}T00:00:00Z`,
            })),
          ),
          { status: 200 },
        );
      }
      requestedStandings.push(url);
      // Batch 1 (t-0, t-1, t-2) succeeds; batch 2 (t-3, t-4, t-5) hits 429.
      if (
        url.includes("/t-0/") ||
        url.includes("/t-1/") ||
        url.includes("/t-2/")
      ) {
        return new Response(
          JSON.stringify([
            { placing: 1, deck: { id: "deck-a", name: "Deck A" } },
          ]),
          { status: 200 },
        );
      }
      return new Response("Too Many Requests", {
        status: 429,
        headers: { ratelimit: '"50-in-5min"; r=0; t=180' },
      });
    }) as typeof fetch;

    const sample = await loadChampionSample({
      fetchFn: mockFetch,
      retryBaseDelayMs: 1,
    });

    expect(sample.tournaments).toBe(3);
    expect(sample.byDeck.get("deck-a")?.titles).toBe(3);
    // Batch 1 (3) + Batch 2 (3) = 6; Batch 3 (t-6..t-8) never requested.
    expect(requestedStandings).toHaveLength(6);
  });

  test("classifies standings for per-tournament caching (valid, skip, unfinished)", () => {
    expect(
      classifyStandingsForCache([
        { placing: null, deck: { id: "a", name: "A" } },
      ]),
    ).toBeNull();

    expect(
      classifyStandingsForCache([
        { placing: 1, decks: { "1": { id: "a", name: "A" } } },
      ]),
    ).toEqual({ status: "skip" });

    expect(
      classifyStandingsForCache([
        { placing: 1, deck: { id: "deck-a", name: "Deck A" } },
        { placing: 2, deck: { name: "Deck B" } },
      ]),
    ).toEqual({
      status: "valid",
      standings: [
        { placing: 1, deckKey: "deck-a" },
        { placing: 2, deckKey: "Deck B" },
      ],
    });
  });

  test("parses IETF ratelimit remaining header and stops proactively when quota is low", async () => {
    expect(
      parseRateLimitRemaining(
        new Headers({ ratelimit: '"50-in-5min"; r=12; t=140' }),
      ),
    ).toBe(12);
    expect(parseRateLimitRemaining(new Headers())).toBeUndefined();

    const requestedStandings: string[] = [];
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/tournaments?")) {
        return new Response(
          JSON.stringify(
            Array.from({ length: 6 }, (_, idx) => ({
              id: `t-${idx}`,
              format: null,
              players: 64,
              date: `2026-12-${String(20 - idx).padStart(2, "0")}T00:00:00Z`,
            })),
          ),
          {
            status: 200,
            headers: { ratelimit: '"50-in-5min"; r=4; t=200' },
          },
        );
      }
      requestedStandings.push(url);
      // Batch 1 reports r=1 remaining; Batch 2 should not be issued.
      return new Response(
        JSON.stringify([
          { placing: 1, deck: { id: "deck-a", name: "Deck A" } },
        ]),
        {
          status: 200,
          headers: { ratelimit: '"50-in-5min"; r=1; t=200' },
        },
      );
    }) as typeof fetch;

    const sample = await loadChampionSample({
      fetchFn: mockFetch,
      retryBaseDelayMs: 1,
    });

    expect(sample.tournaments).toBe(3);
    expect(requestedStandings).toHaveLength(3);
  });

  test("normalizes maxStandardTournaments >= TOURNAMENTS_LIMIT to undefined", () => {
    expect(normalizeMaxStandardTournaments(undefined)).toBeUndefined();
    expect(normalizeMaxStandardTournaments(0)).toBeUndefined();
    expect(normalizeMaxStandardTournaments(-5)).toBeUndefined();
    expect(normalizeMaxStandardTournaments(TOURNAMENTS_LIMIT)).toBeUndefined();
    expect(normalizeMaxStandardTournaments(342)).toBeUndefined();
    expect(normalizeMaxStandardTournaments(12.9)).toBe(12);
    expect(normalizeMaxStandardTournaments(TOURNAMENTS_LIMIT - 1)).toBe(
      TOURNAMENTS_LIMIT - 1,
    );
  });

  test("throws when all standings fail with transient 5xx so empty sample is not cached", async () => {
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/tournaments?")) {
        return new Response(
          JSON.stringify([
            {
              id: "t-0",
              format: null,
              players: 64,
              date: "2026-12-20T00:00:00Z",
            },
          ]),
          { status: 200 },
        );
      }
      return new Response("Internal Server Error", { status: 500 });
    }) as typeof fetch;

    await expect(
      loadChampionSample({
        fetchFn: mockFetch,
        retryBaseDelayMs: 1,
      }),
    ).rejects.toThrow("Champion standings failed");
  });

  test("stops after collecting partial sample when totalBudgetMs is exceeded", async () => {
    const requestedStandings: string[] = [];
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/tournaments?")) {
        return new Response(
          JSON.stringify(
            Array.from({ length: 6 }, (_, idx) => ({
              id: `t-${idx}`,
              format: null,
              players: 64,
              date: `2026-12-${String(20 - idx).padStart(2, "0")}T00:00:00Z`,
            })),
          ),
          { status: 200 },
        );
      }
      requestedStandings.push(url);
      await new Promise((resolve) => setTimeout(resolve, 15));
      return new Response(
        JSON.stringify([
          { placing: 1, deck: { id: "deck-a", name: "Deck A" } },
        ]),
        { status: 200 },
      );
    }) as typeof fetch;

    const sample = await loadChampionSample({
      fetchFn: mockFetch,
      retryBaseDelayMs: 1,
      totalBudgetMs: 10,
    });

    expect(sample.tournaments).toBe(3);
    expect(requestedStandings).toHaveLength(3);
  });
});
