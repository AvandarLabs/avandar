import "../../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { ShotTheme } from "../../../storyboard/schema/themeSchema";

// Loaded after the hooks register, so the scene gets the test Remotion.
const { TypographyScene } = await import("../TypographyScene");
const { makeThemePatchesFromTheme } =
  await import("../../../storyboard/StoryFilm/makeThemePatchesFromTheme/makeThemePatchesFromTheme");
const { BUILT_IN_VIDEO_THEMES } =
  await import("../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments");
const { VideoThemeProvider } =
  await import("../../../videoTheme/VideoThemeProvider/VideoThemeProvider");

/** White emphasis and dark text on a field painted in the scene's accent. */
const ACCENT_FIELD: ShotTheme = {
  ground: "var(--brand)",
  foreground: "#0b0f17",
  "brand-strong": "#ffffff",
};

/** The colors that a plain and an emphasized word are painted in. */
function _getWordColors({
  theme,
  themeId = "classic",
}: Readonly<{ theme: ShotTheme; themeId?: string }>): {
  plain: string | undefined;
  emphasized: string | undefined;
} {
  const markup = renderToStaticMarkup(
    <VideoThemeProvider
      source={{
        library: BUILT_IN_VIDEO_THEMES,
        themeId,
        scope: { overrideIds: [], patches: makeThemePatchesFromTheme(theme) },
      }}
    >
      <TypographyScene frame={60} lines={["One model"]} emphasis={["model"]} />
    </VideoThemeProvider>,
  );
  const [plain, emphasized] = ["One", "model"].map((word) => {
    return new RegExp(`;color:([^;"]+)[^<>]*>${word}<`).exec(markup)?.[1];
  });
  return { plain, emphasized };
}

test("an emphasized word takes the text color on a light accent that hides its own", () => {
  assert.deepEqual(
    _getWordColors({ theme: { ...ACCENT_FIELD, brand: "#ffd43b" } }),
    { plain: "#0b0f17", emphasized: "#0b0f17" },
  );
});

const expectedEmphasisByTheme: Record<string, string> = {
  classic: "#ffffff",
  avandar: "#ffffff",
  starter: "#ffffff",
  "figtree-studio": "#ffffff",
  "inter-studio": "#ffffff",
  "avandar-daylight": "#ffffff",
  "avandar-night": "#0b0f17",
  folio: "#ffffff",
  soundings: "#0b0f17",
  meridian: "#0b0f17",
};

test("the accent expectations cover all built-in themes", () => {
  assert.deepEqual(
    Object.keys(expectedEmphasisByTheme).sort(),
    Array.from(BUILT_IN_VIDEO_THEMES.keys()).sort(),
  );
});

Object.entries(expectedEmphasisByTheme).forEach(([themeId, emphasized]) => {
  test(`an emphasized word uses the readable color on the accent of ${themeId}`, () => {
    assert.deepEqual(_getWordColors({ theme: ACCENT_FIELD, themeId }), {
      plain: "#0b0f17",
      emphasized,
    });
  });
});

test("an emphasized word takes the text color on a light field just under 3:1", () => {
  assert.deepEqual(
    _getWordColors({
      theme: {
        ground: "#f8fafc",
        foreground: "#0f172a",
        "brand-strong": "#5d90ff",
      },
    }),
    { plain: "#0f172a", emphasized: "#0f172a" },
  );
});

test("an emphasized word keeps its color on a dark field it stands out from", () => {
  assert.deepEqual(
    _getWordColors({
      theme: {
        ground: "#03050e",
        foreground: "#f8fafc",
        "brand-strong": "#97c2ff",
      },
    }),
    { plain: "#f8fafc", emphasized: "#97c2ff" },
  );
});

test("a see-through emphasis is judged by the color it is painted in", () => {
  assert.deepEqual(
    _getWordColors({
      theme: {
        ground: "#03050e",
        foreground: "#f8fafc",
        "brand-strong": "#ffffff40",
      },
    }),
    { plain: "#f8fafc", emphasized: "#f8fafc" },
  );
});
