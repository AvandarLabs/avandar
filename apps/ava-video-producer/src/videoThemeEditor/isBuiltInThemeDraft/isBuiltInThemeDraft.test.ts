import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_THEME_DRAFT,
  ThemeDrafts,
  type ThemeDraft,
} from "../ThemeDrafts/ThemeDrafts";
import { isBuiltInThemeDraft } from "./isBuiltInThemeDraft";

const NON_EMPTY_DRAFT: ThemeDraft = {
  patch: {},
  overrides: { "network-graph": {} },
};

test("a built-in theme id with a non-empty draft is a built-in draft", () => {
  assert.equal(ThemeDrafts.isThemeDraftEmpty(NON_EMPTY_DRAFT), false);
  assert.equal(
    isBuiltInThemeDraft({ themeId: "classic", draft: NON_EMPTY_DRAFT }),
    true,
  );
});

test("a built-in theme id with an empty draft is not a built-in draft", () => {
  assert.equal(
    isBuiltInThemeDraft({ themeId: "classic", draft: EMPTY_THEME_DRAFT }),
    false,
  );
});

test("an unknown theme id with a non-empty draft is not a built-in draft", () => {
  assert.equal(
    isBuiltInThemeDraft({
      themeId: "my-custom-theme",
      draft: NON_EMPTY_DRAFT,
    }),
    false,
  );
});

test("a Map property name is not mistaken for a built-in theme id", () => {
  assert.equal(
    isBuiltInThemeDraft({ themeId: "size", draft: NON_EMPTY_DRAFT }),
    false,
  );
  assert.equal(
    isBuiltInThemeDraft({ themeId: "get", draft: NON_EMPTY_DRAFT }),
    false,
  );
});
