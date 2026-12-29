import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { getSvgAttributeMatchesFromMarkup } from "../../../../tests/helpers/getSvgAttributeMatchesFromMarkup/getSvgAttributeMatchesFromMarkup";
import {
  BUILT_IN_VIDEO_THEME_IDS,
  BUILT_IN_VIDEO_THEMES,
} from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { DrawPath } from "./DrawPath";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type { ComponentProps } from "react";

type Line = Omit<ComponentProps<typeof DrawPath>, "frame">;
type Look = {
  name: string;
  themeId: string;
  patches: VideoThemePatch[];
};

const CUE = 24;
const EMPTY = "<svg></svg>";

const LINES: ReadonlyArray<Readonly<{ name: string; line: Line }>> = [
  { name: "plain", line: { d: "M330 520 H630", at: CUE } },
  {
    name: "curved",
    line: {
      curve: { from: { x: 290, y: 191 }, to: { x: 448, y: 323 } },
      at: CUE,
    },
  },
  {
    name: "two strokes in one path",
    line: { d: "M388 10 H404 V90 H388 M572 10 H556 V90 H572", at: CUE },
  },
  { name: "dashed", line: { d: "M330 520 H630", at: CUE, dashed: true } },
];

/** Every built-in theme as it is, and again with hand-drawn lines. */
const LOOKS: ReadonlyArray<Readonly<Look>> = BUILT_IN_VIDEO_THEME_IDS.flatMap(
  (themeId) => {
    return [
      { name: themeId, themeId, patches: [] },
      {
        name: `${themeId}, hand-drawn`,
        themeId,
        patches: [
          {
            other: {
              video: {
                semantic: { sketch: { shape: "$sketch.profile.rough" } },
              },
            },
          },
        ],
      },
    ];
  },
);

const SCENES = LOOKS.flatMap((look) => {
  return LINES.map(({ name, line }) => {
    return { name: `${look.name}, ${name}`, look, line };
  });
});

/** Classic with edges that take no time to draw. */
const INSTANT_LOOK: Readonly<Look> = {
  name: "instant",
  themeId: "classic",
  patches: [{ components: { Edge: { defaultProps: { drawDuration: 0 } } } }],
};

function _draw({
  look,
  line,
  frame,
}: Readonly<{ look: Look; line: Line; frame: number }>): string {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: look.themeId,
    patches: look.patches,
  });
  return renderToStaticMarkup(
    <VideoThemeProvider
      source={VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] })}
      element="none"
    >
      <svg>
        <DrawPath {...line} frame={frame} />
      </svg>
    </VideoThemeProvider>,
  );
}

/** The share of a line that has drawn, or its opacity when it is dashed. */
function _getShown({
  line,
  markup,
}: Readonly<{ line: Line; markup: string }>): number {
  const attribute = line.dashed ? "opacity" : "stroke-dashoffset";
  const [value] = getSvgAttributeMatchesFromMarkup({
    markup,
    attribute,
  }).values.map(Number);
  assert.ok(Number.isFinite(value), `${attribute} in ${markup}`);
  return line.dashed ? value : 1 - value;
}

test("a line paints nothing up to its own cue", () => {
  SCENES.forEach(({ name, look, line }) => {
    [0, CUE - 1, CUE - 0.25, CUE].forEach((frame) => {
      assert.equal(_draw({ look, line, frame }), EMPTY, `${name}, f${frame}`);
    });
  });
});

test("a line shows more of itself from its cue until it is whole", () => {
  SCENES.forEach(({ name, look, line }) => {
    const shown = [CUE + 0.25, CUE + 1, CUE + 6, CUE + 12, CUE + 90].map(
      (frame) => {
        return _getShown({ line, markup: _draw({ look, line, frame }) });
      },
    );
    shown.reduce((before, share) => {
      assert.ok(share > before, `${name}: ${shown.join(", ")}`);
      return share;
    }, 0);
    assert.equal(shown.at(-1), 1, name);
  });
});

test("a line with no draw time is whole on its cue and absent before it", () => {
  LINES.forEach(({ name, line }) => {
    const draw = (frame: number) => {
      return _draw({ look: INSTANT_LOOK, line, frame });
    };
    assert.equal(draw(CUE - 0.25), EMPTY, name);
    assert.equal(_getShown({ line, markup: draw(CUE) }), 1, name);
  });
});
