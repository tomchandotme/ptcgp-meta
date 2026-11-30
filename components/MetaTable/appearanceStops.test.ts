import { expect, test, describe } from "bun:test";
import {
  APPEARANCE_STOPS,
  DEFAULT_MIN_APPEARANCE,
  appearanceHelpText,
  appearanceStopIndex,
  appearanceValueText,
  snapToAppearanceStop,
} from "./appearanceStops";

describe("snapToAppearanceStop", () => {
  test("keeps exact stops", () => {
    for (const stop of APPEARANCE_STOPS) {
      expect(snapToAppearanceStop(stop)).toBe(stop);
    }
  });

  test("snaps between the 1–2–5 cluster", () => {
    expect(snapToAppearanceStop(3)).toBe(2);
    expect(snapToAppearanceStop(4)).toBe(5);
  });

  test("snaps retired 5-step values to the lower stop on a tie", () => {
    expect(snapToAppearanceStop(35)).toBe(30);
    expect(snapToAppearanceStop(45)).toBe(40);
  });

  test("clamps outside the rail", () => {
    expect(snapToAppearanceStop(-4)).toBe(0);
    expect(snapToAppearanceStop(80)).toBe(50);
  });

  test("falls back when the value is not finite", () => {
    expect(snapToAppearanceStop(Number.NaN)).toBe(DEFAULT_MIN_APPEARANCE);
    expect(snapToAppearanceStop(Number.POSITIVE_INFINITY)).toBe(
      DEFAULT_MIN_APPEARANCE,
    );
  });
});

describe("appearanceStopIndex", () => {
  test("maps stops to equal-spaced rail indices", () => {
    expect(appearanceStopIndex(0)).toBe(0);
    expect(appearanceStopIndex(10)).toBe(4);
    expect(appearanceStopIndex(50)).toBe(APPEARANCE_STOPS.length - 1);
  });
});

describe("appearance copy", () => {
  test("describes zero as no minimum", () => {
    expect(appearanceValueText(0)).toBe("no minimum");
    expect(appearanceHelpText(0)).toBe(
      "Every listed deck, including one-offs.",
    );
  });

  test("pluralizes appearance counts", () => {
    expect(appearanceValueText(1)).toBe("1 appearance");
    expect(appearanceValueText(10)).toBe("10 appearances");
    expect(appearanceHelpText(10)).toBe(
      "Hide decks with fewer than 10 appearances.",
    );
  });
});
