/**
 * Tests for delivery theme metadata: saved theme, draft marking, the resolved
 * hash, the font-set digest, and `If-Match` independence.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { stockContracts } from "../../../src/stock/registry/stockContracts";
import { makeSnapshotFromThemeRequest } from "../../../src/videoTheme/makeSnapshotFromThemeRequest";
import {
  BUILT_IN_VIDEO_THEMES,
  makeVideoThemeLibraryFromDocuments,
} from "../../../src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoFontSet } from "../../../src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import { VideoThemeSnapshots } from "../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { PipelineTestFixtures } from "../../../tests/PipelineTestFixtures";
import { buildFontSetDigestFromAssets } from "../buildFontSetDigestFromAssets/buildFontSetDigestFromAssets";
import { createThemeStore } from "../createThemeStore/createThemeStore";
import { getDeliveryThemeFromFilm } from "./getDeliveryThemeFromFilm";
import type { Film } from "../../../src/showcase/showcase.types";
import type { VideoThemeDocument } from "../../../src/videoTheme/videoTheme.types";

const GROUND = {
  other: { video: { atomic: { swatch: { ground: "#201510" } } } },
};
const WARM: VideoThemeDocument = {
  schemaVersion: 1,
  id: "warm",
  label: "Warm",
  extends: "classic",
};

function _makeStockFilm(
  options: Readonly<{ id?: string; theme?: Film["theme"] }> = {},
): Film {
  const contract = stockContracts["data-pipeline"];
  return {
    id: options.id ?? "occlusion-wipe",
    kind: "stock",
    preset: "data-pipeline",
    schemaVersion: 1,
    input: contract.defaultInput,
    source: "apps/ava-video-producer/src/stock/StockGraphic/StockGraphic.tsx",
    frames: contract.loopFrames,
    fps: 30,
    width: 1280,
    height: 800,
    delivery: { width: 1280, height: 800 },
    loop: true,
    showCaptions: false,
    theme: options.theme,
  };
}

const FONT_SET_DIGEST = buildFontSetDigestFromAssets(VideoFontSet.assets);

function _makeStoryboardFilm(): Film {
  const plan = PipelineTestFixtures.fixture();
  return {
    id: plan.id,
    kind: "storyboard",
    plan,
    source: "apps/ava-video-producer/storyboards/pipeline-test.json",
    frames: 60,
    fps: plan.fps,
    width: plan.width,
    height: plan.height,
    delivery: plan.delivery,
    loop: false,
    showCaptions: false,
  };
}

function _makeHelperFilm(theme?: Film["theme"]): Film {
  return {
    id: "helper-curve-out",
    kind: "helper",
    helper: "curve-out",
    assets: [],
    source: "apps/ava-video-producer/src/motion.ts",
    frames: 90,
    fps: 30,
    width: 960,
    height: 600,
    delivery: { width: 960, height: 600 },
    loop: true,
    showCaptions: false,
    theme,
  };
}

test("a film without a theme records classic, its hash, and the font-set digest", () => {
  const film = _makeStockFilm();
  assert.deepEqual(getDeliveryThemeFromFilm(film), {
    themeId: "classic",
    themeHash: VideoThemeSnapshots.toResolvedTheme({
      snapshot: undefined,
      overrideIds: ["occlusion-wipe"],
    }).hash,
    fontSetDigest: FONT_SET_DIGEST,
  });
});

test("every film records the same font-set digest and no per-film font list", () => {
  [_makeStockFilm(), _makeStoryboardFilm(), _makeHelperFilm()].forEach(
    (film) => {
      const delivery = getDeliveryThemeFromFilm(film);
      assert.equal(delivery.fontSetDigest, FONT_SET_DIGEST, film.id);
      assert.equal("filmFontSignature" in delivery, false, film.id);
      assert.equal("fontInstanceDigests" in delivery, false, film.id);
    },
  );
});

test("a themed film records the hash of what it rendered", () => {
  const theme = { themeId: "avandar", documents: [], patches: [] };
  assert.notEqual(
    getDeliveryThemeFromFilm(_makeStockFilm({ theme })).themeHash,
    getDeliveryThemeFromFilm(_makeStockFilm()).themeHash,
  );
});

test("a built-in theme's draft records the built-in it extends and marks the draft", () => {
  const theme = makeSnapshotFromThemeRequest({
    library: BUILT_IN_VIDEO_THEMES,
    id: "avandar",
    patch: GROUND,
  });
  const delivery = getDeliveryThemeFromFilm(_makeStockFilm({ theme }));
  assert.deepEqual([delivery.themeId, delivery.themeDraft], ["avandar", true]);
});

test("a custom theme's draft records the custom theme and marks the draft", () => {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: makeVideoThemeLibraryFromDocuments([WARM]),
    themeId: "warm",
    patches: [GROUND],
  });
  const delivery = getDeliveryThemeFromFilm(_makeStockFilm({ theme }));
  assert.deepEqual([delivery.themeId, delivery.themeDraft], ["warm", true]);
});

test("a saved theme records no draft", () => {
  const theme = { themeId: "avandar", documents: [], patches: [] };
  assert.equal(
    "themeDraft" in getDeliveryThemeFromFilm(_makeStockFilm({ theme })),
    false,
  );
});

test("a custom theme sent with an empty patch is marked as a draft", () => {
  const theme = makeSnapshotFromThemeRequest({
    library: makeVideoThemeLibraryFromDocuments([WARM]),
    id: "warm",
    patch: {},
  });
  const delivery = getDeliveryThemeFromFilm(_makeStockFilm({ theme }));
  assert.deepEqual([delivery.themeId, delivery.themeDraft], ["warm", true]);
});

const NESTED_STUDIO_THEME: VideoThemeDocument = {
  schemaVersion: 1,
  id: "studio-nested",
  label: "Studio Nested",
  extends: "classic",
  other: {
    video: {
      atomic: {
        fontFamily: { primary: "figtreeStudio" },
        fontWeight: { regular: 400, bold: 700 },
      },
    },
  },
  overrides: {
    "data-pipeline": {
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                display: {
                  family: "$atomic.fontFamily.primary",
                  size: "$fontSizes.8xl",
                  weight: "$atomic.fontWeight.bold",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  },
};

test("delivery themeHash stays independent of the saved file's If-Match hash", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "delivery-theme-"));
  try {
    const store = createThemeStore({ directory });
    const created = await store.create(NESTED_STUDIO_THEME);
    const theme = VideoThemeSnapshots.fromLibrary({
      library: makeVideoThemeLibraryFromDocuments([created.document]),
      themeId: "studio-nested",
    });
    const delivery = getDeliveryThemeFromFilm(_makeStockFilm({ theme }));
    assert.notEqual(created.hash, delivery.themeHash);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("helper films resolve delivery themeHash under film.helper", () => {
  const helperDoc: VideoThemeDocument = {
    schemaVersion: 1,
    id: "helper-theme",
    label: "Helper Theme",
    extends: "classic",
    overrides: {
      "curve-out": GROUND,
    },
  };
  const theme = VideoThemeSnapshots.fromLibrary({
    library: makeVideoThemeLibraryFromDocuments([helperDoc]),
    themeId: "helper-theme",
  });
  const delivery = getDeliveryThemeFromFilm(_makeHelperFilm(theme));
  assert.equal(
    delivery.themeHash,
    VideoThemeSnapshots.toResolvedTheme({
      snapshot: theme,
      overrideIds: ["curve-out"],
    }).hash,
  );
});
