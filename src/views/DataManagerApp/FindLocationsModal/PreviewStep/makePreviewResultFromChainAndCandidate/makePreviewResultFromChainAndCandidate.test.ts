import { describe, expect, it } from "vitest";
import {
  CALLE_FALSA_CHAIN,
  makeCandidate,
  SAN_ISIDRO_CHAIN,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { makePreviewResultFromChainAndCandidate } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";

const STREET_TEXT = "Calle Falsa 123, Miraflores, Lima, Peru";
const AREA_TEXT = "San Isidro, Lima, Peru";

const TWO_LEVEL_CHAIN: GeocodeChain = {
  addressKey: "calle falsa 123, miraflores",
  addressText: "Calle Falsa 123, Miraflores",
  levels: [
    { level: 0, text: "Calle Falsa 123, Miraflores, Peru" },
    { level: 1, text: "Miraflores, Peru" },
  ],
};

describe("makePreviewResultFromChainAndCandidate", () => {
  it("shows a confident street address match as an exact address", () => {
    expect(
      makePreviewResultFromChainAndCandidate({
        chain: CALLE_FALSA_CHAIN,
        topCandidate: makeCandidate({ text: STREET_TEXT }),
      }),
    ).toEqual({
      kind: "matched",
      addressKey: CALLE_FALSA_CHAIN.addressKey,
      sampleText: STREET_TEXT,
      label: `${STREET_TEXT} (matched)`,
      precision: "address",
      latitude: -12.12,
      longitude: -77.03,
    });
  });

  it.each([
    ["at the lowest accepted score", 0.4, "matched"],
    ["just below the lowest accepted score", 0.399, "needsWiderArea"],
    ["scored zero", 0, "needsWiderArea"],
  ] as const)(
    "rates a street address match %s like a run does",
    (_name, confidence, expectedKind) => {
      const result = makePreviewResultFromChainAndCandidate({
        chain: TWO_LEVEL_CHAIN,
        topCandidate: makeCandidate({
          text: "Calle Falsa 123, Miraflores, Peru",
          confidence,
        }),
      });

      expect(result.kind).toBe(expectedKind);
    },
  );

  it("does not trust the number of a street address match with no score", () => {
    const result = makePreviewResultFromChainAndCandidate({
      chain: TWO_LEVEL_CHAIN,
      topCandidate: {
        ...makeCandidate({ text: "Calle Falsa 123, Miraflores, Peru" }),
        hasConfidence: false,
      },
    });

    expect(result.kind).toBe("needsWiderArea");
  });

  it.each([
    ["a low score", { confidence: 0.1 }],
    ["no score", { confidence: 0, hasConfidence: false }],
  ])(
    "accepts the top match with %s for an address that starts at the district",
    (_name, score) => {
      const result = makePreviewResultFromChainAndCandidate({
        chain: SAN_ISIDRO_CHAIN,
        topCandidate: {
          ...makeCandidate({ text: AREA_TEXT, resultType: "suburb" }),
          ...score,
        },
      });

      expect(result).toMatchObject({ kind: "matched", precision: "district" });
    },
  );

  it("rates the match by the provider's raw type over its broader label", () => {
    const result = makePreviewResultFromChainAndCandidate({
      chain: CALLE_FALSA_CHAIN,
      topCandidate: {
        ...makeCandidate({ text: STREET_TEXT, resultType: "street" }),
        precision: "building",
      },
    });

    expect(result).toMatchObject({ kind: "matched", precision: "street" });
  });

  it("says nothing matched when the only level has a weak match", () => {
    const result = makePreviewResultFromChainAndCandidate({
      chain: CALLE_FALSA_CHAIN,
      topCandidate: makeCandidate({ text: STREET_TEXT, confidence: 0.2 }),
    });

    expect(result).toEqual({
      kind: "notFound",
      addressKey: CALLE_FALSA_CHAIN.addressKey,
      sampleText: STREET_TEXT,
    });
  });

  it("says nothing matched when the search has no candidate", () => {
    expect(
      makePreviewResultFromChainAndCandidate({
        chain: CALLE_FALSA_CHAIN,
        topCandidate: undefined,
      }).kind,
    ).toBe("notFound");
  });
});
