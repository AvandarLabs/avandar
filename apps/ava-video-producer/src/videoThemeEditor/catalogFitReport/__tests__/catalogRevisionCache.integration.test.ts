import assert from "node:assert/strict";
import test from "node:test";
import { getCachedStockFontSignature } from "../../../showcase/textFit/getCachedStockFontSignature";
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

test("font signatures are reused only for matching slot identities and sources", () => {
  const source = {};
  let calls = 0;
  const calculate = () => {
    return String(++calls);
  };
  const slots = [
    {
      slotId: "first",
      tokenPath: "text.data",
      purpose: undefined,
      role: { fontId: "inter" },
    },
  ];
  const get = (value: typeof slots, theme: object = source) => {
    return getCachedStockFontSignature({
      source: theme,
      preset: "example",
      slots: value,
      calculate,
    });
  };
  assert.equal(get(slots), "1");
  assert.equal(get(structuredClone(slots)), "1");
  assert.equal(get([{ ...slots[0], slotId: "other" }]), "2");
  assert.equal(get(slots, {}), "3");
});
