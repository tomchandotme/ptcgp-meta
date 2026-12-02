import { describe, expect, test } from "bun:test";
import {
  classifyRole,
  enrichMetaRows,
  hasChampRate,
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
  ...overrides,
});

describe("wilsonLowerBound", () => {
  test("returns 0 for empty samples", () => {
    expect(wilsonLowerBound(0, 0)).toBe(0);
  });

  test("is below the raw rate for a small sample", () => {
    const raw = 20 / 32;
    const lower = wilsonLowerBound(20, 32);
    expect(lower).toBeGreaterThan(0.4);
    expect(lower).toBeLessThan(raw);
  });

  test("moves toward the raw rate as n grows", () => {
    const small = wilsonLowerBound(54, 100);
    const large = wilsonLowerBound(540, 1000);
    expect(large).toBeGreaterThan(small);
    expect(large).toBeLessThan(0.54);
  });
});

describe("classifyRole", () => {
  test("labels two or more titles as champion even on low volume", () => {
    expect(
      classifyRole(
        base({ titles: 2, total: 20, sharePercent: 0.4, winPercent: 44 }),
      ),
    ).toBe("champion");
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

  test("labels low-share high-win decks as sleepers", () => {
    expect(
      classifyRole(base({ sharePercent: 0.6, winPercent: 53.7, total: 450 })),
    ).toBe("sleeper");
  });

  test("labels mid-share high-win decks as contenders", () => {
    expect(
      classifyRole(base({ sharePercent: 2.8, winPercent: 53.1, total: 450 })),
    ).toBe("contender");
  });

  test("does not label thin samples", () => {
    expect(
      classifyRole(base({ sharePercent: 5, winPercent: 54, total: 20 })),
    ).toBeUndefined();
  });
});

describe("enrichMetaRows", () => {
  test("joins champion tallies and derives wilson, rates, and role", () => {
    const [row] = enrichMetaRows(
      [
        {
          deck: "Dedenne ex Indeedee ex",
          count: 199,
          sharePercent: 1.47,
          wins: 554,
          losses: 453,
          ties: 23,
          total: 1030,
          winPercent: 53.79,
        },
      ],
      new Map([
        [
          "Dedenne ex Indeedee ex",
          { titles: 2, topFours: 5, topCuts: 8, sampleEntries: 53 },
        ],
      ]),
    );

    expect(row?.titles).toBe(2);
    expect(row?.topFours).toBe(5);
    expect(row?.champPercent).toBeCloseTo(3.77, 2);
    expect(row?.topFourPercent).toBeCloseTo(9.43, 2);
    expect(row?.conversionPercent).toBeCloseTo(15.09, 2);
    expect(row?.role).toBe("champion");
    expect(row?.wilsonLowerPercent).toBeGreaterThan(50);
    expect(hasChampRate(row!)).toBe(true);
  });

  test("leaves champ fields empty when the deck is not in the sample", () => {
    const [row] = enrichMetaRows([base({ deck: "One-off" })]);
    expect(row?.titles).toBeUndefined();
    expect(row?.champPercent).toBeUndefined();
    expect(row?.topFourPercent).toBeUndefined();
    expect(hasChampRate(row!)).toBe(false);
  });
});
