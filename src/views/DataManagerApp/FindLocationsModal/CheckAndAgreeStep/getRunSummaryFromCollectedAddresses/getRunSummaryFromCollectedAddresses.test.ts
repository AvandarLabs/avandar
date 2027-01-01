import { describe, expect, it } from "vitest";
import {
  AVENIDA_CHAIN,
  CALLE_FALSA_CHAIN,
  makeChain,
  makeRunSummary,
  makeSavedSettings,
  SAN_ISIDRO_CHAIN,
  TEST_CHAINS,
  TEST_ROW_COUNT_BY_ADDRESS_KEY,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { getRunSummaryFromCollectedAddresses } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/getRunSummaryFromCollectedAddresses/getRunSummaryFromCollectedAddresses";
import { isChangingAddressSettings } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/isChangingAddressSettings/isChangingAddressSettings";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";

const COLLECTED: CollectAddressChainsResult = {
  chains: [...TEST_CHAINS],
  rowCountByAddressKey: { ...TEST_ROW_COUNT_BY_ADDRESS_KEY },
  rowCount: 4,
  distinctAddressCount: 3,
  missingAddressCount: 3,
};
const ALLOWANCE = { monthlyAllowance: 500, usedThisMonth: 20, remaining: 480 };
const UNCHANGED_RUN = {
  countryCode: "pe",
  language: "en",
  collected: COLLECTED,
  allowance: ALLOWANCE,
  isChangingAddress: false,
};

describe("getRunSummaryFromCollectedAddresses", () => {
  it("counts every address of a dataset with nothing located yet", () => {
    expect(getRunSummaryFromCollectedAddresses(UNCHANGED_RUN)).toEqual(
      makeRunSummary({ remainingLookups: 480 }),
    );
  });

  it("leaves the addresses already located out of the run", () => {
    expect(
      getRunSummaryFromCollectedAddresses({
        ...UNCHANGED_RUN,
        collected: {
          ...COLLECTED,
          chains: [SAN_ISIDRO_CHAIN],
          missingAddressCount: 1,
        },
      }),
    ).toMatchObject({
      alreadyFoundCount: 2,
      addressesToFindCount: 1,
      lookupsNeededCount: 1,
    });
  });

  it("counts already located addresses as new when only the country changes", () => {
    const { addressColumnIds, language } = makeSavedSettings();

    // The collecting read matches found locations by address columns alone,
    // so it still reports two of these three addresses as done.
    expect(
      getRunSummaryFromCollectedAddresses({
        ...UNCHANGED_RUN,
        collected: { ...COLLECTED, missingAddressCount: 1 },
        isChangingAddress: isChangingAddressSettings({
          draft: { addressColumnIds, countryCode: "pe", language },
          saved: makeSavedSettings({ countryCode: "cl" }),
        }),
      }),
    ).toMatchObject({
      alreadyFoundCount: 0,
      addressesToFindCount: 3,
      lookupsNeededCount: 3,
      isChangingAddress: true,
    });
  });

  it("counts addresses that start with the same lookup text once", () => {
    const twinChain = { ...CALLE_FALSA_CHAIN, addressKey: "twin" };

    expect(
      getRunSummaryFromCollectedAddresses({
        ...UNCHANGED_RUN,
        collected: { ...COLLECTED, chains: [CALLE_FALSA_CHAIN, twinChain] },
      }).lookupsNeededCount,
    ).toBe(1);
  });

  it("refuses the whole selection when one address key is over 2,000 bytes", () => {
    const longestKey = "é".repeat(1_000);
    const longestKeyChain = makeChain({ addressText: longestKey });
    const tooLongKeyChain = makeChain({ addressText: `${longestKey}a` });
    const summarize = (chains: CollectAddressChainsResult["chains"]) => {
      return getRunSummaryFromCollectedAddresses({
        ...UNCHANGED_RUN,
        collected: { ...COLLECTED, chains },
      });
    };

    expect(
      summarize([AVENIDA_CHAIN, longestKeyChain]).chainsRefusal,
    ).toBeUndefined();
    expect(summarize([AVENIDA_CHAIN, tooLongKeyChain])).toMatchObject({
      chains: [AVENIDA_CHAIN, tooLongKeyChain],
      chainsRefusal: "chains_invalid",
    });
  });

  it("refuses nothing when every address is already located", () => {
    expect(
      getRunSummaryFromCollectedAddresses({
        ...UNCHANGED_RUN,
        collected: { ...COLLECTED, chains: [], missingAddressCount: 0 },
      }),
    ).toMatchObject({ addressesToFindCount: 0, chainsRefusal: undefined });
  });
});
