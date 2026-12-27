import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getLabelStackRooms } from "./getLabelStackRooms";

/** A studio font, whose lines are broken with their letter spacing. */
const { data } = makeResolvedVideoThemeFromSource({
  library: BUILT_IN_VIDEO_THEMES,
  themeId: "inter-studio",
}).semantic.text.graphic;

/** The baselines of a name and an amount that have too little room. */
function _listBaselines(letterSpacing: number): number[] {
  const [rooms] = getLabelStackRooms({
    role: { ...data, letterSpacing },
    themeSize: 14,
    stacks: [
      {
        rows: [["Retained this period"], ["12"]],
        ...{ width: 130, y: 20, bottom: 30 },
      },
    ],
  });
  return rooms.map(prop("y"));
}

test("without room for the letter spacing, rows are those of unspaced words", () => {
  const unspaced = _listBaselines(0);
  assert.equal(unspaced.length, 2);
  assert.ok(unspaced[1] > unspaced[0]);
  assert.deepEqual(_listBaselines(0.4), unspaced);
});
