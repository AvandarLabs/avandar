/** @jsxRuntime automatic */
/*
 * Curated font sentinel tests: render raw text, measured sentence positions,
 * fitted slots, vertical geometry, stage compositions, fixed films, and helper
 * previews under admitted distinguishable curated faces (`figtreeStudio`,
 * `inter`, `jetbrainsMono`) and supported weights (`400`, `500`, `600`, `700`).
 * Each role is varied separately where a combined sentinel would become
 * invalid, proving no classic font stack leaks and that face, weight, and
 * line-height changes reach actual positioned SVG and stage geometry.
 */
import "../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SentinelVideoTheme } from "../../tests/helpers/SentinelVideoTheme/SentinelVideoTheme";
import { FitText } from "../stock/primitives/FitText/FitText";
import { StockGraphic } from "../stock/StockGraphic/StockGraphic";
import { BUILT_IN_VIDEO_THEMES } from "../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../videoTheme/VideoThemeProvider/VideoThemeProvider";
import type { StockRequest } from "../stock/contracts/StockContract.types";
import type { VideoThemePatch } from "../videoTheme/videoTheme.types";

const { TitleStudy } = await import("../compositions/TitleStudy");
const { HelperComposition } =
  await import("../gallery/HelperGallery/HelperPlayer/HelperComposition");

type RenderStockUnderThemeOptions = {
  request: StockRequest;
  themeId: "figtree-studio" | "inter-studio";
  patches?: readonly VideoThemePatch[];
  frame?: number;
};

function _renderStockUnderTheme({
  request,
  themeId,
  patches = [],
  frame = 90,
}: Readonly<RenderStockUnderThemeOptions>): string {
  return renderToStaticMarkup(
    <VideoThemeProvider
      source={{
        library: BUILT_IN_VIDEO_THEMES,
        themeId,
        scope: { overrideIds: [request.preset], patches },
      }}
    >
      <StockGraphic {...request} frame={frame} />
    </VideoThemeProvider>,
  );
}

test("sentinel markup detector catches HTML entity-encoded quoted classic inline font families", () => {
  const encodedMarkup =
    '<div style="color:#fff;font-family:&#x27;Figtree&#x27;, sans-serif">x</div>';
  assert.deepEqual(
    SentinelVideoTheme.findClassicFontFamiliesInMarkup(encodedMarkup),
    ["font-family Figtree"],
  );
});

test("raw graphic text and code roles emit zero classic font families under studio sentinels", () => {
  const figtreeMarkup = _renderStockUnderTheme({
    request: { preset: "stagger-cards" } as StockRequest,
    themeId: "figtree-studio",
  });
  const interMarkup = _renderStockUnderTheme({
    request: { preset: "stagger-cards" } as StockRequest,
    themeId: "inter-studio",
  });
  assert.deepEqual(
    SentinelVideoTheme.findClassicFontFamiliesInMarkup(figtreeMarkup),
    [],
  );
  assert.deepEqual(
    SentinelVideoTheme.findClassicFontFamiliesInMarkup(interMarkup),
    [],
  );
  assert.match(figtreeMarkup, /Avandar Grove/);
  assert.match(figtreeMarkup, /Avandar Circuit/);
  assert.match(interMarkup, /Avandar Screen/);
  assert.match(interMarkup, /Avandar Circuit/);
});

test("measured sentence positions shift when primary face changes between admitted fonts", () => {
  const presets = [
    "prose-measurement-ledger",
    "utterance-to-model-draft",
  ] as const;
  presets.forEach((preset) => {
    const figtreeMarkup = _renderStockUnderTheme({
      request: { preset } as StockRequest,
      themeId: "figtree-studio",
      frame: 120,
    });
    const interMarkup = _renderStockUnderTheme({
      request: { preset } as StockRequest,
      themeId: "inter-studio",
      frame: 120,
    });
    assert.deepEqual(
      SentinelVideoTheme.findClassicFontFamiliesInMarkup(figtreeMarkup),
      [],
      preset,
    );
    assert.deepEqual(
      SentinelVideoTheme.findClassicFontFamiliesInMarkup(interMarkup),
      [],
      preset,
    );
    const figtreePositions =
      SentinelVideoTheme.getSvgTspanPositionsFromMarkup(figtreeMarkup);
    const interPositions =
      SentinelVideoTheme.getSvgTspanPositionsFromMarkup(interMarkup);
    assert.ok(figtreePositions.length > 0, preset);
    assert.notDeepEqual(figtreePositions, interPositions, preset);
  });
});

test("fitted slots and weights respond to distinguishable admitted faces and weights", () => {
  const lightPatch = SentinelVideoTheme.makeCuratedFontSentinelPatch({
    primary: "figtreeStudio",
    code: "jetbrainsMono",
    weight: 400,
    lineHeightKey: "md",
  });
  const boldInterPatch = SentinelVideoTheme.makeCuratedFontSentinelPatch({
    primary: "inter",
    code: "jetbrainsMono",
    weight: 700,
    lineHeightKey: "md",
  });
  const figtreeMarkup = _renderStockUnderTheme({
    request: { preset: "data-pipeline" } as StockRequest,
    themeId: "figtree-studio",
    patches: [lightPatch],
  });
  const interMarkup = _renderStockUnderTheme({
    request: { preset: "data-pipeline" } as StockRequest,
    themeId: "inter-studio",
    patches: [boldInterPatch],
  });
  assert.deepEqual(
    SentinelVideoTheme.findClassicFontFamiliesInMarkup(figtreeMarkup),
    [],
  );
  assert.deepEqual(
    SentinelVideoTheme.findClassicFontFamiliesInMarkup(interMarkup),
    [],
  );
  assert.match(interMarkup, /font-weight="700"/);
  assert.notDeepEqual(
    SentinelVideoTheme.getSvgTspanPositionsFromMarkup(figtreeMarkup),
    SentinelVideoTheme.getSvgTspanPositionsFromMarkup(interMarkup),
  );
});

function _renderFitLineHeight(lineHeightKey: "122" | "lg"): string {
  const sampleText =
    "Studio typography measures every wrapped line baseline accurately.";
  return renderToStaticMarkup(
    <VideoThemeProvider
      source={{
        library: BUILT_IN_VIDEO_THEMES,
        themeId: "figtree-studio",
        scope: {
          patches: [
            SentinelVideoTheme.makeCuratedFontSentinelPatch({
              primary: "figtreeStudio",
              weight: 400,
              lineHeightKey,
            }),
          ],
        },
      }}
    >
      <svg>
        <FitText
          text={sampleText}
          x={20}
          y={40}
          width={180}
          fontSize={16}
          maxLines={4}
        />
      </svg>
    </VideoThemeProvider>,
  );
}

test("vertical geometry updates when studio line height changes on multi-line fitted text", () => {
  const tightYs = SentinelVideoTheme.getSvgTspanPositionsFromMarkup(
    _renderFitLineHeight("122"),
  ).map((position) => {
    return position.y;
  });
  const tallYs = SentinelVideoTheme.getSvgTspanPositionsFromMarkup(
    _renderFitLineHeight("lg"),
  ).map((position) => {
    return position.y;
  });
  assert.ok(tightYs.length >= 2);
  assert.notDeepEqual(tightYs, tallYs);
});

test("fixed films and helper previews draw admitted studio faces with no classic font leak", () => {
  (globalThis as { __testFrame?: number }).__testFrame = 90;
  (["figtree-studio", "inter-studio"] as const).forEach((themeId) => {
    const expectedFace =
      themeId === "figtree-studio" ? /Avandar Grove/ : /Avandar Screen/;
    const titleMarkup = renderToStaticMarkup(
      <VideoThemeProvider
        source={{
          library: BUILT_IN_VIDEO_THEMES,
          themeId,
          scope: { overrideIds: ["title-study"] },
        }}
      >
        <TitleStudy />
      </VideoThemeProvider>,
    );
    const helperMarkup = renderToStaticMarkup(
      <VideoThemeProvider source={{ library: BUILT_IN_VIDEO_THEMES, themeId }}>
        <HelperComposition helperId="enter" />
      </VideoThemeProvider>,
    );
    assert.deepEqual(
      SentinelVideoTheme.findClassicFontFamiliesInMarkup(titleMarkup),
      [],
      `${themeId} title-study`,
    );
    assert.deepEqual(
      SentinelVideoTheme.findClassicFontFamiliesInMarkup(helperMarkup),
      [],
      `${themeId} helper`,
    );
    assert.match(titleMarkup, expectedFace);
    assert.match(helperMarkup, expectedFace);
  });
});
