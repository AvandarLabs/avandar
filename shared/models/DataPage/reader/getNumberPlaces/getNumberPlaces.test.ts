/** Checks number pairing when row columns stack on a phone. */
import { describe, expect, it } from "vitest";
import { getNumberPlaces } from "$/models/DataPage/reader/getNumberPlaces/getNumberPlaces.ts";

describe("getNumberPlaces", () => {
  it("four numbers make two pairs", () => {
    const places = getNumberPlaces([
      { id: "a", isNumber: true },
      { id: "b", isNumber: true },
      { id: "c", isNumber: true },
      { id: "d", isNumber: true },
    ]);

    expect(places).toEqual(
      new Map([
        ["a", { side: "start", isOnFirstLine: true }],
        ["b", { side: "end", isOnFirstLine: true }],
        ["c", { side: "start", isOnFirstLine: false }],
        ["d", { side: "end", isOnFirstLine: false }],
      ]),
    );
  });

  it("the last of three stands alone", () => {
    const places = getNumberPlaces([
      { id: "a", isNumber: true },
      { id: "b", isNumber: true },
      { id: "c", isNumber: true },
    ]);

    expect(places).toEqual(
      new Map([
        ["a", { side: "start", isOnFirstLine: true }],
        ["b", { side: "end", isOnFirstLine: true }],
        ["c", { side: "alone", isOnFirstLine: false }],
      ]),
    );
  });

  it("a chart between two numbers ends the pair", () => {
    const places = getNumberPlaces([
      { id: "a", isNumber: true },
      { id: "chart", isNumber: false },
      { id: "b", isNumber: true },
      { id: "c", isNumber: true },
    ]);

    expect(places).toEqual(
      new Map([
        ["a", { side: "alone", isOnFirstLine: true }],
        ["b", { side: "start", isOnFirstLine: false }],
        ["c", { side: "end", isOnFirstLine: false }],
      ]),
    );
  });

  it("numbers beside a map pair up under it", () => {
    const places = getNumberPlaces([
      { id: "map", isNumber: false },
      { id: "a", isNumber: true },
      { id: "b", isNumber: true },
      { id: "c", isNumber: true },
    ]);

    expect(places).toEqual(
      new Map([
        ["a", { side: "start", isOnFirstLine: false }],
        ["b", { side: "end", isOnFirstLine: false }],
        ["c", { side: "alone", isOnFirstLine: false }],
      ]),
    );
  });

  it("a row without numbers has no places", () => {
    const places = getNumberPlaces([
      { id: "chart", isNumber: false },
      { id: "map", isNumber: false },
    ]);

    expect(places).toEqual(new Map());
  });
});
