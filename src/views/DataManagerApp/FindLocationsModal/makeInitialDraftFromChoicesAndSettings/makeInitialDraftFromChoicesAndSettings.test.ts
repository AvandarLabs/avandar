import { describe, expect, it } from "vitest";
import {
  CITY_COLUMN,
  DISTRICT_COLUMN,
  makeAddressColumn,
  makeSavedSettings,
  STREET_COLUMN,
  TEST_COLUMNS,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { makeInitialDraftFromChoicesAndSettings } from "@/views/DataManagerApp/FindLocationsModal/makeInitialDraftFromChoicesAndSettings/makeInitialDraftFromChoicesAndSettings";

describe("makeInitialDraftFromChoicesAndSettings", () => {
  it("preselects by name and follows the app language when nothing is saved", () => {
    expect(
      makeInitialDraftFromChoicesAndSettings({
        choices: TEST_COLUMNS,
        saved: undefined,
        uiLocale: "es",
      }),
    ).toEqual({
      addressColumnIds: [STREET_COLUMN.id, DISTRICT_COLUMN.id, CITY_COLUMN.id],
      countryCode: undefined,
      language: "es",
    });
  });

  it("starts from the saved settings", () => {
    const saved = makeSavedSettings({
      addressColumnIds: [DISTRICT_COLUMN.id, CITY_COLUMN.id],
      countryCode: "cl",
      language: "es",
    });

    expect(
      makeInitialDraftFromChoicesAndSettings({
        choices: TEST_COLUMNS,
        saved,
        uiLocale: "en",
      }),
    ).toEqual({
      addressColumnIds: [DISTRICT_COLUMN.id, CITY_COLUMN.id],
      countryCode: "cl",
      language: "es",
    });
  });

  it("drops a saved column the dataset no longer has", () => {
    const removedColumn = makeAddressColumn({ name: "barrio", columnIdx: 8 });
    const saved = makeSavedSettings({
      addressColumnIds: [removedColumn.id, CITY_COLUMN.id],
    });

    expect(
      makeInitialDraftFromChoicesAndSettings({
        choices: TEST_COLUMNS,
        saved,
        uiLocale: "en",
      }).addressColumnIds,
    ).toEqual([CITY_COLUMN.id]);
  });
});
