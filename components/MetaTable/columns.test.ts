import { describe, expect, test } from "bun:test";
import type { ParsedMetaRow } from "@/utils/crawler";
import { getRecordLanes } from "./columns";

const row = (overrides: Partial<ParsedMetaRow> = {}): ParsedMetaRow => ({
  deck: "Test",
  ...overrides,
});

describe("getRecordLanes", () => {
  test("keeps a floor so single-digit slips still have a lane", () => {
    expect(getRecordLanes([row({ wins: 9, losses: 4, ties: 0 })])).toEqual({
      wins: 2,
      losses: 2,
      ties: 1,
    });
  });

  test("sizes lanes to the widest formatted figure in the table", () => {
    expect(
      getRecordLanes([
        row({ wins: 9, losses: 4, ties: 0 }),
        row({ wins: 2153, losses: 1733, ties: 100 }),
      ]),
    ).toEqual({
      wins: 5,
      losses: 5,
      ties: 3,
    });
  });
});
