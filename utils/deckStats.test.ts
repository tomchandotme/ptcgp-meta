import { describe, expect, test } from "bun:test";
import {
  classifyRole,
  decisiveWinPercent,
  enrichMetaRows,
  hasChampRate,
  wilsonBounds,
  wilsonLowerBound,
} from "./deckStats";
import type { ParsedMetaRow } from "./crawler";

const base = (overrides: Partial<ParsedMetaRow> = {}): ParsedMetaRow => ({
  deck: "Test Deck",
  count: 40,
  sharePercent: 5,
  wins: 200,
  losses: 180,
  ties: 10,
  total: 390,
  winPercent: 51.3,
  wilsonLowerPercent: 46.3,
  ...overrides,
});

describe("wilsonBounds & wilsonLowerBound", () => {
  test("returns 0 for empty samples", () => {
    expect(wilsonLowerBound(0, 0)).toBe(0);
    expect(wilsonBounds(0, 0)).toEqual({ lower: 0, upper: 0 });
  });

  test("brackets the raw rate with lower < raw < upper", () => {
    const raw = 20 / 32;
    const { lower, upper } = wilsonBounds(20, 32);
    expect(lower).toBeGreaterThan(0.4);
    expect(lower).toBeLessThan(raw);
    expect(upper).toBeGreaterThan(raw);
    expect(upper).toBeLessThan(0.85);
  });

  test("narrows toward the raw rate as n grows", () => {
    const small = wilsonBounds(54, 100);
    const large = wilsonBounds(540, 1000);
    expect(large.lower).toBeGreaterThan(small.lower);
    expect(large.upper).toBeLessThan(small.upper);
    expect(large.lower).toBeLessThan(0.54);
  });
});

describe("decisiveWinPercent", () => {
  test("computes win rate excluding ties", () => {
    expect(decisiveWinPercent(50, 40)).toBeCloseTo(55.56, 2);
    expect(decisiveWinPercent(0, 0)).toBeUndefined();
    expect(decisiveWinPercent(undefined, 10)).toBeUndefined();
  });
});

describe("classifyRole", () => {
  test("labels multi-title decks as champion when volume and win rate meet guardrails", () => {
    expect(
      classifyRole(
        base({ titles: 2, total: 60, sharePercent: 1.5, winPercent: 52 }),
      ),
    ).toBe("champion");
  });

  test("does not label low-volume or losing multi-title decks as champion", () => {
    expect(
      classifyRole(
        base({ titles: 2, total: 20, sharePercent: 0.4, winPercent: 44 }),
      ),
    ).toBeUndefined();
    expect(
      classifyRole(
        base({ titles: 2, total: 200, sharePercent: 5, winPercent: 45 }),
      ),
    ).toBe("trap");
  });

  test("labels popular losing decks as traps", () => {
    expect(
      classifyRole(base({ sharePercent: 4.6, winPercent: 46.6, total: 200 })),
    ).toBe("trap");
  });

  test("labels popular 50%+ decks as staples", () => {
    expect(
      classifyRole(base({ sharePercent: 12.7, winPercent: 50.4, total: 8000 })),
    ).toBe("staple");
  });

  test("labels low-share (<2%) high-win decks with solid Wilson floor as sleepers", () => {
    expect(
      classifyRole(
        base({
          sharePercent: 0.9,
          winPercent: 54.6,
          wilsonLowerPercent: 46.2,
          total: 250,
        }),
      ),
    ).toBe("sleeper");
  });

  test("labels mid-share (2-3.5%) strong decks as contenders", () => {
    expect(
      classifyRole(
        base({
          sharePercent: 2.8,
          winPercent: 53.1,
          wilsonLowerPercent: 47.2,
          total: 450,
        }),
      ),
    ).toBe("contender");
  });

  test("does not label thin samples", () => {
    expect(
      classifyRole(base({ sharePercent: 5, winPercent: 54, total: 20 })),
    ).toBeUndefined();
  });
});

describe("enrichMetaRows", () => {
  test("joins by deckId so identical display names do not share champion stats", () => {
    const rows = enrichMetaRows(
      [
        {
          deckId: "miraidon-ex-b3a-magnezone-b1a",
          deck: "Miraidon ex Magnezone",
          count: 199,
          sharePercent: 9.66,
          wins: 562,
          losses: 477,
          ties: 22,
          total: 1061,
          winPercent: 52.97,
        },
        {
          deckId: "miraidon-ex-b3a-magnezone-a2",
          deck: "Miraidon ex Magnezone",
          count: 2,
          sharePercent: 0.1,
          wins: 2,
          losses: 4,
          ties: 0,
          total: 6,
          winPercent: 33.33,
        },
      ],
      new Map([
        [
          "miraidon-ex-b3a-magnezone-b1a",
          {
            titles: 2,
            topFours: 8,
            topCuts: 14,
            sampleEntries: 50,
            expectedTitles: 1.0,
            expectedTopFours: 4.0,
            bestPlacing: 1,
          },
        ],
      ]),
    );

    expect(rows[0]).toMatchObject({
      titles: 2,
      topFours: 8,
      champPercent: 4,
      topFourPercent: 16,
      conversionPercent: 28,
      topFourIndex: 2,
      role: "champion",
    });
    expect(rows[0]?.wilsonUpperPercent).toBeGreaterThan(55);
    expect(rows[0]?.decisiveWinPercent).toBeCloseTo(54.09, 2);

    expect(rows[1]?.titles).toBeUndefined();
    expect(rows[1]?.role).toBeUndefined();
    expect(hasChampRate(rows[1]!)).toBe(false);
  });

  test("rolls variant tallies up to combined archetype slugs when combine=true", () => {
    const [row] = enrichMetaRows(
      [
        {
          deckId: "hydreigon-b1",
          deck: "Hydreigon",
          count: 158,
          sharePercent: 7.67,
          wins: 450,
          losses: 350,
          ties: 20,
          total: 820,
          winPercent: 54.88,
        },
      ],
      new Map([
        [
          "hydreigon-mega-absol-ex-b1",
          {
            titles: 2,
            topFours: 5,
            topCuts: 8,
            sampleEntries: 40,
            expectedTitles: 0.8,
            expectedTopFours: 3.2,
            bestPlacing: 1,
          },
        ],
      ]),
      { combine: true },
    );

    expect(row?.titles).toBe(2);
    expect(row?.topFours).toBe(5);
    expect(row?.topFourIndex).toBeCloseTo(1.56, 2);
    expect(row?.role).toBe("champion");
  });

  test("leaves champ fields empty when the deck is not in the sample", () => {
    const [row] = enrichMetaRows([base({ deck: "One-off" })]);
    expect(row?.titles).toBeUndefined();
    expect(row?.champPercent).toBeUndefined();
    expect(row?.topFourPercent).toBeUndefined();
    expect(hasChampRate(row!)).toBe(false);
  });
});
