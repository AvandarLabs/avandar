import { describe, expect, it } from "vitest";
import {
  CALLE_FALSA_CHAIN,
  SAN_ISIDRO_CHAIN,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  countDistinctFirstLookups,
  firstLookupText,
} from "@/views/DataManagerApp/FindLocationsModal/chainLookups/chainLookupHelpers";

describe("firstLookupText", () => {
  it("is the chain's most specific level", () => {
    expect(
      firstLookupText({
        addressKey: "calle falsa 123, miraflores",
        addressText: "Calle Falsa 123, Miraflores",
        levels: [
          { level: 0, text: "Calle Falsa 123, Miraflores, Peru" },
          { level: 1, text: "Miraflores, Peru" },
        ],
      }),
    ).toBe("Calle Falsa 123, Miraflores, Peru");
  });
});

describe("countDistinctFirstLookups", () => {
  it("counts addresses that start with the same text once", () => {
    const twinChain = { ...CALLE_FALSA_CHAIN, addressKey: "twin" };

    expect(
      countDistinctFirstLookups([
        CALLE_FALSA_CHAIN,
        twinChain,
        SAN_ISIDRO_CHAIN,
      ]),
    ).toBe(2);
  });
});
