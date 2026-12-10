import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../../../stock/registry/stockContracts";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { EMPTY_THEME_DRAFT, ThemeDrafts } from "../../ThemeDrafts/ThemeDrafts";
import { makeCatalogFitFixturesFromContracts } from "../makeCatalogFitFixturesFromContracts";

test("fixtures reuse their preset snapshot within one revision only", () => {
  const original = ThemeDrafts.toSnapshot;
  let calls = 0;
  Object.assign(ThemeDrafts, {
    toSnapshot: (...args: Parameters<typeof original>) => {
      calls += 1;
      return original(...args);
    },
  });
  try {
    const create = (revision: string) => {
      return makeCatalogFitFixturesFromContracts({
        library: BUILT_IN_VIDEO_THEMES,
        themeId: "classic",
        draft: EMPTY_THEME_DRAFT,
        revision,
        contracts: { "decision-fork": stockContracts["decision-fork"] },
      });
    };
    const fixtures = create("one");
    fixtures[0].check();
    fixtures[1].check();
    assert.equal(calls, 1);
    create("two")[0].check();
    assert.equal(calls, 2);
  } finally {
    Object.assign(ThemeDrafts, { toSnapshot: original });
  }
});
