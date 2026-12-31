import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { makeAtlasThemeChoicesFromThemes } from "./makeAtlasThemeChoicesFromThemes";

const warm = { id: "warm", label: "Warm", builtIn: false, extends: "classic" };
const ids = [
  "avandar-daylight",
  "avandar-night",
  "folio",
  "soundings",
  "meridian",
];

test("Atlas choices retain the five bundled choices and deduplicate custom themes", () => {
  const choices = makeAtlasThemeChoicesFromThemes([warm, warm], "warm");
  const choiceIds = choices.map(prop("id"));
  assert.deepEqual(choiceIds, [...ids, "warm"]);
  assert.equal(
    choiceIds.filter((id) => {
      return id === "warm";
    }).length,
    1,
  );
});

test("Atlas choices include only the active legacy theme", () => {
  const legacyChoices = makeAtlasThemeChoicesFromThemes([], "classic").map(
    prop("id"),
  );
  const presetChoices = makeAtlasThemeChoicesFromThemes([], "folio").map(
    prop("id"),
  );
  assert.deepEqual(legacyChoices, [...ids, "classic"]);
  assert.deepEqual(presetChoices, ids);
});
