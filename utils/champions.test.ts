import { describe, expect, test } from "bun:test";
import { tallyStandings, type ChampionTally } from "./champions";

describe("tallyStandings", () => {
  test("counts entries, titles, and top-8 finishes by deck name", () => {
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

    expect(byDeck.get("Hoopa ex Mega Absol ex")).toEqual({
      titles: 1,
      topCuts: 2,
      sampleEntries: 3,
    });
    expect(byDeck.get("Suicune ex Baxcalibur")).toEqual({
      titles: 0,
      topCuts: 1,
      sampleEntries: 1,
    });
    expect(byDeck.get("Entei ex Charizard")).toEqual({
      titles: 1,
      topCuts: 1,
      sampleEntries: 1,
    });
    expect(byDeck.size).toBe(3);
  });

  test("accumulates across tournaments on the same map", () => {
    const byDeck = new Map<string, ChampionTally>();
    tallyStandings(
      [{ placing: 1, deck: { name: "Vespiquen ex Shuckle ex" } }],
      byDeck,
    );
    tallyStandings(
      [
        { placing: 6, deck: { name: "Vespiquen ex Shuckle ex" } },
        { placing: 12, deck: { name: "Vespiquen ex Shuckle ex" } },
      ],
      byDeck,
    );

    expect(byDeck.get("Vespiquen ex Shuckle ex")).toEqual({
      titles: 1,
      topCuts: 2,
      sampleEntries: 3,
    });
  });
});
