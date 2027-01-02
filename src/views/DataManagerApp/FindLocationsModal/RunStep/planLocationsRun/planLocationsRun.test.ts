import { describe, expect, it } from "vitest";
import {
  AVENIDA_CHAIN,
  CALLE_FALSA_CHAIN,
  makeRunSummary,
  SAN_ISIDRO_CHAIN,
  TEST_CHAINS,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { planLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/RunStep/planLocationsRun/planLocationsRun";

describe("planLocationsRun", () => {
  it("sends every new address when the workspace has lookups to spare", () => {
    expect(planLocationsRun(makeRunSummary())).toEqual({
      chainsToSend: TEST_CHAINS,
      lookupCount: 3,
      isTrimmedByAllowance: false,
      isCappedAtMaximum: false,
    });
  });

  it("sends the addresses most rows share when lookups run short", () => {
    expect(
      planLocationsRun(
        makeRunSummary({
          chains: [SAN_ISIDRO_CHAIN, AVENIDA_CHAIN, CALLE_FALSA_CHAIN],
          remainingLookups: 2,
        }),
      ),
    ).toMatchObject({
      chainsToSend: [CALLE_FALSA_CHAIN, SAN_ISIDRO_CHAIN],
      lookupCount: 2,
      isTrimmedByAllowance: true,
    });
  });

  it("keeps an address whose first lookup is already being sent", () => {
    const twinChain = { ...CALLE_FALSA_CHAIN, addressKey: "twin" };

    expect(
      planLocationsRun(
        makeRunSummary({
          chains: [CALLE_FALSA_CHAIN, twinChain, AVENIDA_CHAIN],
          lookupsNeededCount: 2,
          remainingLookups: 1,
        }),
      ),
    ).toMatchObject({
      chainsToSend: [CALLE_FALSA_CHAIN, twinChain],
      lookupCount: 1,
    });
  });

  it("sends nothing when no lookups are left", () => {
    expect(
      planLocationsRun(makeRunSummary({ remainingLookups: 0 })),
    ).toMatchObject({
      chainsToSend: [],
      lookupCount: 0,
      isTrimmedByAllowance: true,
    });
  });

  it("sends nothing from a refused selection, even when lookups run short", () => {
    expect(
      planLocationsRun(
        makeRunSummary({
          chainsRefusal: "chains_invalid",
          remainingLookups: 1,
        }),
      ),
    ).toMatchObject({ chainsToSend: [], lookupCount: 0 });
  });

  it("says when the dataset has more new addresses than one run takes", () => {
    expect(
      planLocationsRun(makeRunSummary({ addressesToFindCount: 12_000 }))
        .isCappedAtMaximum,
    ).toBe(true);
  });
});
