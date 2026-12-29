/** Schedule caps, brace and total cues, and share-caption contrast. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SvgTextEnvelopes } from "../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { SchoolCostSatchel } from "../SchoolCostSatchel";
import { DEFAULT_INPUT } from "../SchoolCostSatchel.fixtures";
import type { Input } from "../SchoolCostSatchel.schema";

const FIVE_INPUT: Input = {
  ...DEFAULT_INPUT,
  expenses: [
    ...DEFAULT_INPUT.expenses,
    {
      id: "meal",
      label: "School meal",
      object: "meal",
      amount: 4,
    },
    {
      id: "slip",
      label: "Activity fee",
      object: "fee-slip",
      amount: 5,
    },
  ],
};

function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return renderToStaticMarkup(
    createElement(SchoolCostSatchel, {
      frame,
      input,
      accent: "#81d7bd",
      id: "packet15-schedule",
    }),
  );
}
type RenderAtMotionOptions = {
  frame: number;
  input: Input;
  tempo: number;
  staggerScale: number;
  loopFade?: number;
};

function _getClassicMotionTheme({
  tempo,
  staggerScale,
  loopFade,
}: Readonly<{
  tempo: number;
  staggerScale: number;
  loopFade?: number;
}>): ReturnType<typeof VideoThemeSnapshots.fromLibrary> {
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
    patches: [
      {
        other: {
          video: {
            semantic: {
              motion: {
                tempo,
                staggerScale,
                ...(loopFade === undefined
                  ? {}
                  : { loopFade: { graphic: loopFade } }),
              },
            },
          },
        },
      },
    ],
  });
}

function _renderAtMotion({
  frame,
  input,
  tempo,
  staggerScale,
  loopFade,
}: Readonly<RenderAtMotionOptions>): string {
  const theme = _getClassicMotionTheme({
    tempo,
    staggerScale,
    loopFade,
  });
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: VideoThemeSnapshots.toSource({
        snapshot: theme,
        overrideIds: [],
      }),
      element: "none",
      children: createElement(SchoolCostSatchel, {
        frame,
        input,
        accent: "#81d7bd",
        id: "packet15-motion",
      }),
    }),
  );
}
function _getLabeledText({
  markup,
  label,
}: Readonly<{ markup: string; label: string }>) {
  return SvgTextEnvelopes.getTextElementEnvelopesFromFragment(markup).find(
    propEq("ariaLabel", label),
  );
}
function _hasBrace(markup: string): boolean {
  return markup.includes('data-total-bracket="true"');
}
function _assertHoldShowsTotal({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): void {
  const total = input.expenses.reduce((sum, expense) => {
    return sum + expense.amount;
  }, 0);
  assert.ok(_hasBrace(markup), "The sum brace must be painted");
  assert.ok(
    _getLabeledText({ markup, label: input.sceneLabels.total }),
    "The total label must be painted",
  );
  assert.ok(
    SvgTextEnvelopes.getTextElementEnvelopesFromFragment(markup).some(
      (entry) => {
        return entry.ariaLabel === String(total) && entry.fontSize >= 28;
      },
    ),
    "The total value must be painted",
  );
  input.expenses.forEach((expense) => {
    assert.ok(
      _getLabeledText({ markup, label: expense.label }),
      `${expense.label} must be painted`,
    );
  });
}

test("five expenses at tempo 1 and stagger 3 keep a readable total before the loop fade", () => {
  [150, 165].forEach((frame) => {
    _assertHoldShowsTotal({
      markup: _renderAtMotion({
        frame,
        input: FIVE_INPUT,
        tempo: 1,
        staggerScale: 3,
      }),
      input: FIVE_INPUT,
    });
  });
});
test("five expenses at tempo 0.8 and stagger 3 keep a readable total before the loop fade", () => {
  [150, 165].forEach((frame) => {
    _assertHoldShowsTotal({
      markup: _renderAtMotion({
        frame,
        input: FIVE_INPUT,
        tempo: 0.8,
        staggerScale: 3,
      }),
      input: FIVE_INPUT,
    });
  });
});
test("every tempo, stagger and expense count still shows the total before the loop fade", () => {
  [2, 3, 4, 5].forEach((numExpenses) => {
    const input = {
      ...FIVE_INPUT,
      expenses: FIVE_INPUT.expenses.slice(0, numExpenses),
    };
    [0.8, 1, 1.5].forEach((tempo) => {
      [0, 1, 2, 3].forEach((staggerScale) => {
        [12, 30].forEach((loopFade) => {
          const fadeAt = 180 - loopFade;
          [fadeAt - 18, fadeAt - 3].forEach((frame) => {
            _assertHoldShowsTotal({
              markup: _renderAtMotion({
                frame,
                input,
                tempo,
                staggerScale,
                loopFade,
              }),
              input,
            });
          });
        });
      });
    });
  });
});
test("the brace stays hidden at f102 and appears at f103", () => {
  assert.equal(_hasBrace(_render({ frame: 102, input: DEFAULT_INPUT })), false);
  assert.equal(_hasBrace(_render({ frame: 103, input: DEFAULT_INPUT })), true);
});
test("the listed total stays hidden at f111 and appears at f112", () => {
  const before = _render({ frame: 111, input: DEFAULT_INPUT });
  const shown = _render({ frame: 112, input: DEFAULT_INPUT });
  assert.equal(
    _getLabeledText({ markup: before, label: "Listed cost" }),
    undefined,
  );
  assert.ok(_getLabeledText({ markup: shown, label: "Listed cost" }));
});
test("five objects at a slow tempo keep the brace hidden until the last amount lands", () => {
  const before = _renderAtMotion({
    frame: 118,
    input: FIVE_INPUT,
    tempo: 0.8,
    staggerScale: 1,
  });
  const landed = _renderAtMotion({
    frame: 119,
    input: FIVE_INPUT,
    tempo: 0.8,
    staggerScale: 1,
  });
  assert.equal(
    _getLabeledText({ markup: before, label: "Activity fee" }),
    undefined,
  );
  assert.equal(_hasBrace(before), false);
  assert.ok(_getLabeledText({ markup: landed, label: "Activity fee" }));
});
test("a slow tempo reveals the first amount at its scaled contact", () => {
  const before = _renderAtMotion({
    frame: 58,
    input: DEFAULT_INPUT,
    tempo: 0.8,
    staggerScale: 1,
  });
  const contact = _renderAtMotion({
    frame: 59,
    input: DEFAULT_INPUT,
    tempo: 0.8,
    staggerScale: 1,
  });
  assert.equal(_getLabeledText({ markup: before, label: "3" }), undefined);
  assert.ok(_getLabeledText({ markup: contact, label: "3" }));
});
test("share bars stay dimmed while the share caption keeps full contrast", () => {
  const markup = _render({ frame: 150, input: DEFAULT_INPUT });
  const shareAt = markup.indexOf('data-share-id="book"');
  assert.ok(shareAt >= 0);
  const afterShare = markup.slice(shareAt);
  const captionAt = afterShare.indexOf('aria-label="3 / 6"');
  const groupEnd = afterShare.indexOf("</g>");
  assert.ok(captionAt >= 0 && groupEnd >= 0);
  assert.ok(
    groupEnd < captionAt,
    "The share caption must sit outside the dimmed bar group",
  );
  const beforeShare = markup.slice(0, shareAt);
  assert.match(beforeShare.slice(-240), /opacity="0.4"/);
});
