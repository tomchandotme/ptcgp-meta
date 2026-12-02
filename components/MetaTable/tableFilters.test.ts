import { describe, expect, test } from "bun:test";
import type { ParsedMetaRow } from "@/utils/crawler";
import {
  countFinishCuts,
  finishHelpText,
  matchesFinishCut,
  matchesTableFilters,
} from "./tableFilters";

const row = (overrides: Partial<ParsedMetaRow> = {}): ParsedMetaRow => ({
  deck: "Giratina ex Darkrai ex",
  count: 40,
  ...overrides,
});

describe("matchesFinishCut", () => {
  test("all keeps every deck", () => {
    expect(matchesFinishCut(row(), "all")).toBe(true);
    expect(matchesFinishCut(row({ titles: 2, topFours: 4 }), "all")).toBe(true);
  });

  test("top4 keeps any top-4 or title", () => {
    expect(matchesFinishCut(row({ topFours: 1 }), "top4")).toBe(true);
    expect(matchesFinishCut(row({ titles: 1, topFours: 0 }), "top4")).toBe(
      true,
    );
    expect(matchesFinishCut(row(), "top4")).toBe(false);
  });

  test("champ keeps first-place decks only", () => {
    expect(matchesFinishCut(row({ titles: 1, topFours: 3 }), "champ")).toBe(
      true,
    );
    expect(matchesFinishCut(row({ titles: 0, topFours: 2 }), "champ")).toBe(
      false,
    );
  });
});

describe("matchesTableFilters", () => {
  const field = {
    query: "",
    minAppearance: 10,
    cut: "all" as const,
  };

  test("drops decks below the appearance floor", () => {
    expect(matchesTableFilters(row({ count: 9 }), field)).toBe(false);
    expect(matchesTableFilters(row({ count: 10 }), field)).toBe(true);
  });

  test("matches deck names without regard to case", () => {
    expect(matchesTableFilters(row(), { ...field, query: "giratina" })).toBe(
      true,
    );
    expect(matchesTableFilters(row(), { ...field, query: "charizard" })).toBe(
      false,
    );
  });

  test("applies the finish cut after search and appearances", () => {
    const champ = row({ count: 20, titles: 1, topFours: 2 });
    const top4 = row({
      deck: "Meowscarada",
      count: 20,
      titles: 0,
      topFours: 1,
    });

    expect(
      matchesTableFilters(champ, { ...field, minAppearance: 10, cut: "champ" }),
    ).toBe(true);
    expect(
      matchesTableFilters(top4, { ...field, minAppearance: 10, cut: "champ" }),
    ).toBe(false);
    expect(
      matchesTableFilters(top4, { ...field, minAppearance: 10, cut: "top4" }),
    ).toBe(true);
  });
});

describe("countFinishCuts", () => {
  test("counts nested cuts from the filtered field", () => {
    const rows = [
      row({ deck: "A", count: 20, titles: 2, topFours: 4 }),
      row({ deck: "B", count: 20, titles: 0, topFours: 1 }),
      row({ deck: "C", count: 20 }),
      row({ deck: "D hidden", count: 2, titles: 1, topFours: 1 }),
    ];

    expect(countFinishCuts(rows, { query: "", minAppearance: 10 })).toEqual({
      all: 3,
      top4: 2,
      champ: 1,
    });
  });
});

describe("finishHelpText", () => {
  test("describes the selected cut", () => {
    expect(finishHelpText("all")).toContain("search and appearances");
    expect(finishHelpText("top4")).toContain("top-4");
    expect(finishHelpText("champ")).toContain("first-place");
  });
});
