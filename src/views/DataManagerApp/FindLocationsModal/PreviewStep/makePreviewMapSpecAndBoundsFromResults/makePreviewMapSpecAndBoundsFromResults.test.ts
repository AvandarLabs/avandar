import { describe, expect, it } from "vitest";
import { makePreviewMapSpecAndBoundsFromResults } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewMapSpecAndBoundsFromResults/makePreviewMapSpecAndBoundsFromResults";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";

function _makeMatched(options: {
  addressKey: string;
  longitude: number;
}): PreviewResult {
  const { addressKey, longitude } = options;
  return {
    kind: "matched",
    addressKey,
    sampleText: addressKey,
    label: addressKey,
    precision: "address",
    latitude: -12.1,
    longitude,
  };
}

describe("makePreviewMapSpecAndBoundsFromResults", () => {
  it("numbers each match's pin by its place in the list", () => {
    const { spec } = makePreviewMapSpecAndBoundsFromResults([
      _makeMatched({ addressKey: "first", longitude: -77.03 }),
      { kind: "needsWiderArea", addressKey: "second", sampleText: "second" },
      _makeMatched({ addressKey: "third", longitude: -77.01 }),
    ]);

    const pins = Object.values(spec.sources).flatMap((source) => {
      return source.data.features.map((feature) => {
        return [feature.properties?.pinNumber, feature.geometry];
      });
    });
    expect(pins).toEqual([
      ["1", { type: "Point", coordinates: [-77.03, -12.1] }],
      ["3", { type: "Point", coordinates: [-77.01, -12.1] }],
    ]);
  });

  it("draws the pin numbers over the pins", () => {
    const { spec } = makePreviewMapSpecAndBoundsFromResults([
      _makeMatched({ addressKey: "first", longitude: -77.03 }),
    ]);

    expect(
      spec.layers.map((layer) => {
        return [layer.type, layer.source in spec.sources];
      }),
    ).toEqual([
      ["circle", true],
      ["symbol", true],
    ]);
  });

  it("frames every pin", () => {
    const { bounds } = makePreviewMapSpecAndBoundsFromResults([
      _makeMatched({ addressKey: "first", longitude: -77.03 }),
      _makeMatched({ addressKey: "second", longitude: -77.01 }),
    ]);

    expect(bounds).toEqual([
      [-77.03, -12.1],
      [-77.01, -12.1],
    ]);
  });

  it("has no bounds when nothing matched", () => {
    expect(
      makePreviewMapSpecAndBoundsFromResults([
        { kind: "notFound", addressKey: "only", sampleText: "only" },
      ]).bounds,
    ).toBeUndefined();
  });
});
