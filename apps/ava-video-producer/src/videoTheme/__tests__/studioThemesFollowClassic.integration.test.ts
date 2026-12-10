/**
 * The Studio themes state only what differs from `classic` in each text role,
 * so a change to a `classic` role's size, weight or colour reaches both.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { isPlainObject, makeObject, objectValuesMap } from "@avandar/utils";
import { getValueAtPath } from "../getValueAtPath";
import { makeResolvedVideoThemeFromLibrary } from "../makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { BUILT_IN_VIDEO_THEMES } from "../makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { mergeVideoThemePatches } from "../mergeVideoThemeLayers/mergeVideoThemePatches/mergeVideoThemePatches";
import type {
  ResolvedTypeStyle,
  VideoThemeDocument,
  VideoThemeLibrary,
} from "../videoTheme.types";

const TEXT_GROUPS = ["graphic", "stage"] as const;
// Two valid references per field. A moved role takes the one it does not
// hold, so every role moves and stays valid.
const FIELD_MOVES = [
  ["size", "$fontSizes.md", "$fontSizes.lg"],
  ["weight", "$atomic.fontWeight.medium", "$atomic.fontWeight.semibold"],
  ["color", "$color.accent", "$color.highlight"],
] as const;

function _moveRole(role: unknown): Record<string, string> {
  return Object.fromEntries(
    FIELD_MOVES.map(([field, first, second]) => {
      const heldReference = getValueAtPath({ source: role, path: [field] });
      return [field, heldReference === first ? second : first];
    }),
  );
}
// The built-in library with every `classic` text role's size, weight and
// colour moved to another valid reference.
function _makeLibraryWithMovedClassic(): VideoThemeLibrary {
  const classic = BUILT_IN_VIDEO_THEMES.get("classic");
  assert.ok(classic);
  const text = makeObject(TEXT_GROUPS, {
    valueFn: (group) => {
      const roles = getValueAtPath({
        source: classic,
        path: ["other", "video", "semantic", "text", group],
      });
      assert.ok(isPlainObject(roles));
      return objectValuesMap(roles, _moveRole);
    },
  });
  const moved: VideoThemeDocument = {
    ...classic,
    other: mergeVideoThemePatches(
      { other: classic.other },
      { other: { video: { semantic: { text } } } },
    ).other,
  };
  return new Map<string, VideoThemeDocument>([
    ...BUILT_IN_VIDEO_THEMES,
    ["classic", moved],
  ]);
}
// The resolved size, weight or colour of each Studio text role that does not
// equal the same `classic` role's, as `<themeId> text.<group>.<role>.<field>`.
function _listFieldsThatDifferFromClassic(
  library: VideoThemeLibrary,
): string[] {
  const classicText = makeResolvedVideoThemeFromLibrary({
    library,
    themeId: "classic",
  }).semantic.text;
  return ["figtree-studio", "inter-studio"].flatMap((themeId) => {
    const studioText = makeResolvedVideoThemeFromLibrary({ library, themeId })
      .semantic.text;
    return TEXT_GROUPS.flatMap((group) => {
      const studioRoles: Record<string, ResolvedTypeStyle> = studioText[group];
      return Object.entries(classicText[group]).flatMap(
        ([name, classicRole]) => {
          return (["fontSize", "fontWeight", "color"] as const)
            .filter((field) => {
              return studioRoles[name]?.[field] !== classicRole[field];
            })
            .map((field) => {
              return `${themeId} text.${group}.${name}.${field}`;
            });
        },
      );
    });
  });
}

test("both Studio themes take every text role's size, weight and colour from classic", () => {
  assert.deepEqual(_listFieldsThatDifferFromClassic(BUILT_IN_VIDEO_THEMES), []);
  assert.deepEqual(
    _listFieldsThatDifferFromClassic(_makeLibraryWithMovedClassic()),
    [],
  );
});
