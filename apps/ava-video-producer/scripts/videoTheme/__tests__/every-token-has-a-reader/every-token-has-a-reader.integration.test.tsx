/*
 * No dead tokens: every semantic and component token is read by a renderer,
 * or referenced by a token that is. Readers are found four ways: stock
 * shapes report reads while all 170 stock presets render, the continuity
 * plan builder reports reads through a usage proxy for all 36 compositions
 * and sample films, stage CSS modules name `--video-*` variables, and stage
 * TSX, with its comments removed, names token paths, or calls
 * `useVideoProps({ name: "Name", props: {} })` and names the prop.
 * `sketch.profile`,
 * `camera.presets`, and `motion.easingProfiles` are menus: one member in
 * use keeps the whole menu, like an atomic scale.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromLibrary } from "../../../../src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { BUILT_IN_VIDEO_THEMES } from "../../../../src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  AUDITED_TOKEN_PATHS,
  LIVE_TOKEN_PATHS,
  READS,
} from "./every-token-has-a-reader.fixtures";

test("every reader source finds tokens, so a broken collector cannot pass the audit", () => {
  Object.entries(READS).forEach(([name, reads]) => {
    return assert.ok(reads.length > 0, name);
  });
});

test("every token is read by a renderer or referenced by one that is", () => {
  assert.deepEqual(
    AUDITED_TOKEN_PATHS.filter((tokenPath) => {
      return !LIVE_TOKEN_PATHS.has(tokenPath);
    }),
    [],
  );
});

test("studio semantic font and numeric tokens have actual renderer readers", () => {
  const studioPrimary = makeResolvedVideoThemeFromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
  });
  assert.equal(studioPrimary.atomic.fontFamily.primary, "figtreeStudio");
  assert.equal(studioPrimary.atomic.fontFamily.code, "jetbrainsMono");
  assert.equal(
    studioPrimary.semantic.text.graphic.figure.fontVariantNumeric,
    "tabular-nums",
  );
  const figtreeDoc = BUILT_IN_VIDEO_THEMES.get("figtree-studio");
  const figtreeGraphic = (
    figtreeDoc?.other as
      | Readonly<{
          video?: Readonly<{
            semantic?: Readonly<{
              text?: Readonly<{
                graphic?: Readonly<{
                  data?: Readonly<{ family?: string }>;
                  code?: Readonly<{ family?: string }>;
                }>;
              }>;
            }>;
          }>;
        }>
      | undefined
  )?.video?.semantic?.text?.graphic;
  assert.equal(figtreeGraphic?.data?.family, "$atomic.fontFamily.primary");
  assert.equal(figtreeGraphic?.code?.family, "$atomic.fontFamily.code");
  assert.ok(LIVE_TOKEN_PATHS.has("atomic.fontFamily"));
  assert.ok(LIVE_TOKEN_PATHS.has("atomic.fontWeight"));
  assert.ok(LIVE_TOKEN_PATHS.has("text.graphic.data"));
  assert.ok(LIVE_TOKEN_PATHS.has("text.graphic.figure"));
  assert.ok(LIVE_TOKEN_PATHS.has("text.graphic.code"));
  assert.ok(LIVE_TOKEN_PATHS.has("text.stage.caption"));
  assert.ok(LIVE_TOKEN_PATHS.has("text.stage.heroFigure"));
});
