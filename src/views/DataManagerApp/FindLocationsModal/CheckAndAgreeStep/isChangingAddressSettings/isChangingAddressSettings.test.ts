import { describe, expect, it } from "vitest";
import {
  CITY_COLUMN,
  DISTRICT_COLUMN,
  makeSavedSettings,
  STREET_COLUMN,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { isChangingAddressSettings } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/isChangingAddressSettings/isChangingAddressSettings";
import type { AddressSettingsDraft } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

const SAVED_DRAFT: AddressSettingsDraft = {
  addressColumnIds: [STREET_COLUMN.id, DISTRICT_COLUMN.id, CITY_COLUMN.id],
  countryCode: "pe",
  language: "en",
};

describe("isChangingAddressSettings", () => {
  it("is false when nothing is saved yet", () => {
    expect(
      isChangingAddressSettings({ draft: SAVED_DRAFT, saved: undefined }),
    ).toBe(false);
  });

  it.each([
    { label: "nothing changes", change: {}, isChanging: false },
    {
      label: "only the language changes",
      change: { language: "es" },
      isChanging: false,
    },
    {
      label: "only the country changes",
      change: { countryCode: "cl" },
      isChanging: true,
    },
    {
      label: "the columns are reordered",
      change: {
        addressColumnIds: [
          DISTRICT_COLUMN.id,
          STREET_COLUMN.id,
          CITY_COLUMN.id,
        ],
      },
      isChanging: true,
    },
    {
      label: "the last column is removed",
      change: { addressColumnIds: [STREET_COLUMN.id, DISTRICT_COLUMN.id] },
      isChanging: true,
    },
  ])("is $isChanging when $label", ({ change, isChanging }) => {
    expect(
      isChangingAddressSettings({
        draft: { ...SAVED_DRAFT, ...change },
        saved: makeSavedSettings(),
      }),
    ).toBe(isChanging);
  });
});
