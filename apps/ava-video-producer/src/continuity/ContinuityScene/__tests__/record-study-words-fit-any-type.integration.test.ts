/*
 * The words of the record study in any type and on any ground a theme may set:
 * the film is never refused for a word, no word is cut or lies on another, and
 * all of them can be read.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerPresentationHooks";
import assert from "node:assert/strict";
import test from "node:test";
import study from "../../../../storyboards/explainers/study-record-to-relationships.json";
import { getDrawnStockPaintFromMarkup } from "../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { getStoryboardTextFitReport } from "../../../showcase/textFit/getStoryboardTextFitReport";
import { storyboardSchema } from "../../../storyboard/schema/schema";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { StockThemeExtreme } from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type { Bounds, StudyScene } from "./bodyTransitionStudies.fixtures";
import { prop } from "@avandar/utils";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { drawDiagram, getBodyBounds, getStagePaint, isWithin, toStageBounds } =
  await import("./bodyTransitionStudies.fixtures");
const {
  getClearSpace,
  getWalkInput,
  getWalkReach,
  listRecordTags,
  listWalkBounds,
  makeRecordScene,
} = await import("./recordStudy.fixtures");

type Word = Bounds & Readonly<{ label: string }>;

const LAST_FRAME = 449;
/** Beat frames after the words arrive, in the glide and at the end. */
const BEAT_FRAMES = [24, 100, 223];
const HEADER = "DIRECTED TRAVERSAL";
const CAPTION = "A selected path through a connected system";
/** How much of a line's box is empty over its capitals and under its tails. */
const EMPTY_SHARE = { above: 0.2, below: 0.06 };
/** The least contrast at which text of any size can be read. */
const LEAST_CONTRAST = 4.5;

function _makeSemanticPatch(
  semantic: Readonly<Record<string, unknown>>,
): VideoThemePatch {
  return { other: { video: { semantic } } };
}

function _makeSpacingPatch(letterSpacing: number): VideoThemePatch {
  const roles = ["eyebrow", "heading", "label", "detail", "caption", "data"];
  const graphic = Object.fromEntries(
    roles.map((role) => {
      return [role, { letterSpacing }];
    }),
  );
  return _makeSemanticPatch({ text: { graphic } });
}

/** Every step of a theme's type scale, larger by one share. */
function _makeLargerTypePatch({
  themeId,
  share,
}: Readonly<{ themeId: string; share: number }>): VideoThemePatch {
  const { fontSizes } = makeRecordScene({ themeId }).theme.mantine;
  return {
    fontSizes: Object.fromEntries(
      Object.entries(fontSizes).map(([step, size]) => {
        return [step, `${Number.parseFloat(String(size)) * share}px`];
      }),
    ),
  };
}

function _makeSmallStepPatch(size: number): VideoThemePatch {
  return { fontSizes: { "3xs": `${size}px` } };
}

/** Type a theme of measured letters may set the details in. */
const STUDIO_ROWS: StockThemeExtreme[] = [
  "figtree-studio",
  "inter-studio",
].flatMap((themeId) => {
  return Object.entries({
    "as shipped": [],
    ...Object.fromEntries(
      [13, 14, 18, 36, 40, 96].map((size) => {
        return [`small type at ${size}`, [_makeSmallStepPatch(size)]];
      }),
    ),
    ...Object.fromEntries(
      [1.15, 1.25].map((share) => {
        return [
          `all type times ${share}`,
          [_makeLargerTypePatch({ themeId, share })],
        ];
      }),
    ),
    ...Object.fromEntries(
      [0.05, 0.1, 0.125, 0.24, 0.4].map((spacing) => {
        return [`letters ${spacing}em apart`, [_makeSpacingPatch(spacing)]];
      }),
    ),
    "small type at 96, letters 0.4em apart": [
      _makeSmallStepPatch(96),
      _makeSpacingPatch(0.4),
    ],
  }).map(([name, patches]) => {
    return { name: `${themeId}, ${name}`, themeId, patches };
  });
});
const CLASSIC_ROWS: StockThemeExtreme[] = [
  ...["classic", "avandar"].flatMap((themeId) => {
    return [14, 18].map((size) => {
      const patches = [_makeSmallStepPatch(size)];
      return { name: `${themeId}, small type at ${size}`, themeId, patches };
    });
  }),
  ...[0.125, 0.24, 0.4].map((spacing) => {
    const patches = [_makeSpacingPatch(spacing)];
    const name = `classic, letters ${spacing}em apart`;
    return { name, themeId: "classic", patches };
  }),
  ...makeStockTextExtremes({
    fontSizeSteps: ["xs", "sm", "md", "lg", "28"],
    textRoles: ["label", "detail", "data"],
  }),
];
/**
 * The two words of the preset itself that a type step of Classic at more than
 * twice its size sets over other text: the header over the summary, and the
 * caption over the details above it.
 */
const TOUCHING: Readonly<Record<string, string>> = {
  "font-step-xs-at-36": HEADER,
  "font-step-xs-at-40": HEADER,
  "font-step-xs-at-96": HEADER,
  "font-step-lg-at-96": CAPTION,
};

/** The letters of every word the walk paints on a frame of its beat. */
function _listWords({
  scene,
  beatFrame,
}: Readonly<{ scene: StudyScene; beatFrame: number }>): Word[] {
  return getStagePaint({ scene, beatIndex: 1, beatFrame }).labels.map(
    ({ top, bottom, ...word }) => {
      const height = bottom - top;
      return {
        ...word,
        top: top + height * EMPTY_SHARE.above,
        bottom: bottom - height * EMPTY_SHARE.below,
      };
    },
  );
}

/** The names of the nodes and the facts under them. */
function _listNodeWords(scene: Readonly<StudyScene>): string[] {
  return getWalkInput(scene).nodes.flatMap(({ label, detail }) => {
    return [label, detail!];
  });
}

/** How far a word reaches into the ring of the node it comes closest to. */
function _getDepthInRing({
  scene,
  beatFrame,
  word,
}: Readonly<{ scene: StudyScene; beatFrame: number; word: Word }>): number {
  const reach = getWalkReach(scene).node;
  const depths = getWalkInput(scene).nodes.map(({ x, y }) => {
    const { left, top, right, bottom } = toStageBounds({
      scene,
      beatIndex: 1,
      beatFrame,
      bounds: {
        left: x - reach,
        top: y - reach,
        right: x + reach,
        bottom: y + reach,
      },
    });
    const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
    const distance = Math.hypot(
      Math.max(word.left - middle.x, 0, middle.x - word.right),
      Math.max(word.top - middle.y, 0, middle.y - word.bottom),
    );
    return (right - left) / 2 - distance;
  });
  return Math.max(...depths);
}

STUDIO_ROWS.forEach(({ name, themeId, patches }) => {
  test(`no word stops the film, ${name}`, () => {
    const report = getStoryboardTextFitReport({
      plan: storyboardSchema.parse(study),
      theme: VideoThemeSnapshots.fromLibrary({
        library: BUILT_IN_VIDEO_THEMES,
        themeId,
        patches,
      }),
    });
    assert.equal(report.ok, true, JSON.stringify(report.issues));
  });
});

[...STUDIO_ROWS, ...CLASSIC_ROWS].forEach(({ name, themeId, patches }) => {
  test(`every word is whole and in a place of its own, ${name}`, () => {
    const scene = makeRecordScene({ themeId, patches });
    const [tag] = listRecordTags({ scene, frame: LAST_FRAME });
    const outer = getBodyBounds(scene);
    const nodeWords = _listNodeWords(scene).sort();
    BEAT_FRAMES.forEach((beatFrame) => {
      const words = _listWords({ scene, beatFrame });
      const drawn = words.filter(({ label }) => {
        return nodeWords.includes(label);
      });
      const names = drawn.map(prop("label"));
      assert.deepEqual(names.sort(), nodeWords, `beat f${beatFrame}`);
      drawn.forEach((word) => {
        const where = `beat f${beatFrame}: ${JSON.stringify(word)}`;
        assert.ok(isWithin({ inner: word, outer }), where);
        const depth = _getDepthInRing({ scene, beatFrame, word });
        assert.ok(depth <= 0, `${where} is ${depth} inside a node`);
      });
      words.forEach((word, index) => {
        words.slice(index + 1).forEach((other) => {
          if ([word.label, other.label].includes(TOUCHING[name])) {
            return;
          }
          const space = getClearSpace({ first: word, second: other });
          const pair = `"${word.label}" and "${other.label}"`;
          assert.ok(space > 0, `beat f${beatFrame}: ${pair} touch`);
        });
      });
      listWalkBounds({ scene, beatFrame }).forEach((second) => {
        const space = getClearSpace({ first: tag, second });
        assert.ok(space > 0, `beat f${beatFrame}: ${JSON.stringify(second)}`);
      });
    });
  });
});

const COLOR_ROWS = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, color: {} };
  }),
  {
    name: "a light theme",
    themeId: "classic",
    color: {
      ground: "#ffffff",
      surface: "#eef2f5",
      text: "#101820",
      textMuted: "#4a5a66",
      accent: "#0b5cad",
    },
  },
  {
    name: "a light surface",
    themeId: "classic",
    color: { surface: "#eef2f5" },
  },
  {
    name: "clear accents",
    themeId: "classic",
    color: { accent: "#ffffff40", inactive: "#ffffff00" },
  },
];

COLOR_ROWS.forEach(({ name, themeId, color }) => {
  test(`every word of the walk can be read on its ground, ${name}`, () => {
    const patches = [_makeSemanticPatch({ color })];
    const scene = makeRecordScene({ themeId, patches });
    const { texts, rects } = getDrawnStockPaintFromMarkup(
      drawDiagram({ scene, beatIndex: 1, beatFrame: 223 }),
    );
    // The first box is the diagram's own ground, under all of its words.
    const background = rects[0].attributes.fill;
    assert.equal(background, scene.theme.semantic.color.ground);
    // The nodes' words, the header, the summary and the caption.
    assert.equal(texts.length, _listNodeWords(scene).length + 3);
    texts.forEach(({ text, attributes }) => {
      const contrast = TextContrast.getContrastRatioFromColors({
        foreground: attributes.fill,
        background,
      });
      const where = `"${text}" at ${contrast.toFixed(1)} to 1`;
      assert.ok(contrast >= LEAST_CONTRAST, where);
    });
  });
});

COLOR_ROWS.slice(0, 5).forEach(({ name, themeId, color }) => {
  test(`the tag brings a ground its name can be read on, ${name}`, () => {
    const patches = [_makeSemanticPatch({ color })];
    const { theme } = makeRecordScene({ themeId, patches });
    const contrast = TextContrast.getContrastRatioFromColors({
      foreground: theme.semantic.text.stage.sharedObject.color,
      background: theme.components.SharedObject.fill,
    });
    assert.ok(contrast >= LEAST_CONTRAST, `${contrast.toFixed(1)} to 1`);
  });
});
