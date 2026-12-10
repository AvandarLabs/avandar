/**
 * Every host gate loads the whole shipped font set once per document, so a
 * face loads even when the only role that uses it is one the film never
 * paints.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactNode } from "react";
import { useGatedFilmReadiness } from "../../../showcase/GatedLiveFilm/useGatedFilmReadiness";
import { storyboardSchema } from "../../../storyboard/schema/schema";
import { makeVideoThemeLibraryFromDocuments } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoFontSet } from "../../../videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { createFontGateHarness } from "./createFontGateHarness";
import type { Film } from "../../../showcase/showcase.types";
import type { VideoThemeDocument } from "../../../videoTheme/videoTheme.types";
import type { FontHostMode } from "../fontReadiness.types";

type Props = { film: Film };

const CAPTION_SEMIBOLD_THEME: VideoThemeDocument = {
  schemaVersion: 1,
  id: "caption-semibold",
  label: "Caption Semibold",
  extends: "inter-studio",
  other: {
    video: {
      semantic: {
        text: {
          stage: {
            caption: {
              family: "$atomic.fontFamily.primary",
              weight: "$atomic.fontWeight.semibold",
            },
          },
        },
      },
    },
  },
};

/**
 * A storyboard whose only shot is a title card (title and kicker roles) under
 * a theme that puts the caption role, which this film never paints, on an
 * Inter weight no painted role uses.
 */
function _makeTitleOnlyFilm(): Film {
  const plan = storyboardSchema.parse({
    version: 1,
    id: "title-only",
    title: "Title only",
    description: "One title shot",
    sourceNotes: ["Synthetic fixture for whole font set readiness"],
    purpose: "standalone",
    fps: 30,
    width: 1280,
    height: 800,
    delivery: { width: 640, height: 400 },
    captions: false,
    shots: [
      {
        id: "opening",
        scene: "title",
        durationInFrames: 66,
        transitionInFrames: 0,
        props: { name: "Ready", kicker: "Now" },
      },
    ],
  });
  return {
    id: "title-only",
    kind: "storyboard",
    plan,
    source: "apps/ava-video-producer/storyboards/title-only.json",
    frames: 66,
    fps: 30,
    width: 1280,
    height: 800,
    delivery: { width: 640, height: 400 },
    loop: false,
    showCaptions: false,
    theme: VideoThemeSnapshots.fromLibrary({
      library: makeVideoThemeLibraryFromDocuments([CAPTION_SEMIBOLD_THEME]),
      themeId: "caption-semibold",
    }),
  };
}

function ReadinessProbe({ film }: Readonly<Props>): ReactNode {
  const readiness = useGatedFilmReadiness({
    film,
    previewFrames: film.frames,
    captions: false,
  });
  return createElement("span", null, readiness.fontReadiness.status);
}

test("an Inter weight only the unpainted caption role uses is loaded by the time the film is ready", async () => {
  const harness = createFontGateHarness();
  try {
    await harness.renderInHost({
      element: createElement(ReadinessProbe, { film: _makeTitleOnlyFilm() }),
      config: { loadBundledLegacyFonts: true },
    });
    await harness.settleUntil(() => {
      return harness.container.textContent === "ready";
    });
    assert.equal(harness.container.textContent, "ready");
    assert.ok(
      harness.listFaces().some((face) => {
        return (
          face.family === "Avandar Screen" &&
          face.weight === "600" &&
          face.status === "loaded"
        );
      }),
    );
  } finally {
    await harness.cleanup();
  }
});

async function _assertHostLoadsFontSetOnce(
  options: Readonly<{
    mode: FontHostMode;
    loadBundledLegacyFonts: boolean;
    expectedCount: number;
  }>,
): Promise<void> {
  const { mode, loadBundledLegacyFonts, expectedCount } = options;
  const expected = VideoFontSet.getHostAssets(loadBundledLegacyFonts)
    .map((asset) => {
      return `${asset.cssFamily}|${asset.weight}`;
    })
    .sort();
  assert.equal(expected.length, expectedCount);
  const harness = createFontGateHarness();
  try {
    await harness.renderGate({ mode, loadBundledLegacyFonts });
    await harness.settleUntil(() => {
      return (
        harness.container.textContent === "ready-frame" &&
        harness.getHandles().length === 0 &&
        harness.listFaces().length === expectedCount
      );
    });
    const registered = harness
      .listFaces()
      .map((face) => {
        return `${face.family}|${face.weight}`;
      })
      .sort();
    assert.deepEqual(registered, expected);
    const fetchCountAfterFirstGate = harness.fetchCount();
    await harness.renderSecondGate({ mode, loadBundledLegacyFonts });
    assert.equal(harness.secondContainer.textContent, "ready-frame");
    assert.equal(harness.getHandles().length, 0);
    assert.equal(harness.fetchCount(), fetchCountAfterFirstGate);
    assert.equal(harness.listFaces().length, expectedCount);
  } finally {
    await harness.cleanup();
  }
}

test("a browser host with legacy fonts on registers all 15 faces once per document", async () => {
  await _assertHostLoadsFontSetOnce({
    mode: "browser",
    loadBundledLegacyFonts: true,
    expectedCount: 15,
  });
});

test("a Remotion host with legacy fonts off registers the 14 curated faces once per document", async () => {
  await _assertHostLoadsFontSetOnce({
    mode: "remotion",
    loadBundledLegacyFonts: false,
    expectedCount: 14,
  });
});
