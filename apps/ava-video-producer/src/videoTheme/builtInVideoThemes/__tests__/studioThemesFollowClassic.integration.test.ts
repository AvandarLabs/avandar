/**
 * The Studio themes state only what differs from `classic` in each text role,
 * so a change to a `classic` role's size, weight or colour reaches both.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getValueAtPath } from "../../getValueAtPath";
import { makeResolvedVideoThemeFromLibrary } from "../../makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { BUILT_IN_VIDEO_THEMES } from "../../makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { mergeVideoThemePatches } from "../../mergeVideoThemeLayers/mergeVideoThemePatches/mergeVideoThemePatches";
import type {
  ResolvedTypeStyle,
  VideoThemeDocument,
  VideoThemeLibrary,
} from "../../videoTheme.types";

type RoleFields = Readonly<Record<string, string>>;

const STUDIO_THEME_IDS = ["figtree-studio", "inter-studio"] as const;
const TEXT_GROUPS = ["graphic", "stage"] as const;
const COMPARED_FIELDS = ["fontSize", "fontWeight", "color"] as const;
// Two valid references per field. A moved role takes the one it does not
// hold, so every role moves and stays valid.
const FIELD_MOVES = [
  ["size", "$fontSizes.md", "$fontSizes.lg"],
  ["weight", "$atomic.fontWeight.medium", "$atomic.fontWeight.semibold"],
  ["color", "$color.accent", "$color.highlight"],
] as const;

function _moveRole(role: RoleFields): RoleFields {
  return Object.fromEntries(
    FIELD_MOVES.map(([field, first, second]) => {
      return [field, role[field] === first ? second : first];
    }),
  );
}
function _moveRoles(
  roles: Readonly<Record<string, RoleFields>>,
): Readonly<Record<string, RoleFields>> {
  return Object.fromEntries(
    Object.entries(roles).map(([name, role]) => {
      return [name, _moveRole(role)];
    }),
  );
}
// The built-in library with every `classic` text role's size, weight and
// colour moved to another valid reference.
function _makeLibraryWithMovedClassic(): VideoThemeLibrary {
  const classic = BUILT_IN_VIDEO_THEMES.get("classic");
  assert.ok(classic);
  const text = Object.fromEntries(
    TEXT_GROUPS.map((group) => {
      const roles = getValueAtPath({
        source: classic,
        path: ["other", "video", "semantic", "text", group],
      }) as Readonly<Record<string, RoleFields>>;
      return [group, _moveRoles(roles)];
    }),
  );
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
// Each Studio text role field that does not equal the same `classic` field.
function _listFieldsThatDifferFromClassic(
  library: VideoThemeLibrary,
): string[] {
  const classic = makeResolvedVideoThemeFromLibrary({
    library,
    themeId: "classic",
  }).semantic.text;
  return STUDIO_THEME_IDS.flatMap((themeId) => {
    const studio = makeResolvedVideoThemeFromLibrary({ library, themeId })
      .semantic.text;
    return TEXT_GROUPS.flatMap((group) => {
      const studioRoles: Readonly<Record<string, ResolvedTypeStyle>> =
        studio[group];
      return Object.entries(classic[group]).flatMap(([name, classicRole]) => {
        return COMPARED_FIELDS.filter((field) => {
          return studioRoles[name]?.[field] !== classicRole[field];
        }).map((field) => {
          return `${themeId} text.${group}.${name}.${field}`;
        });
      });
    });
  });
}

test("both Studio themes take every text role's size, weight and colour from classic", () => {
  assert.deepEqual(
    _listFieldsThatDifferFromClassic(_makeLibraryWithMovedClassic()),
    [],
  );
});
