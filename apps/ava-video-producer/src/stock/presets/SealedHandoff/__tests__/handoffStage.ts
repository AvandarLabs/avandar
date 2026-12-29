import assert from "node:assert/strict";
import test from "node:test";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { SealedHandoff } from "../SealedHandoff";
import { DEFAULT_INPUT, fixtures } from "../SealedHandoff.fixtures";
import { inputSchema, type Input } from "../SealedHandoff.schema";
import { propEq } from "@avandar/utils";

const DENSE = fixtures[2].input;
const CHANGED = fixtures[3].input;

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  dense: DENSE,
  changed: CHANGED,
  minimum: fixtures[1].input,
  "one line": { ...DEFAULT_INPUT, brief: DEFAULT_INPUT.brief.slice(0, 1) },
  "dense sealed": { ...DENSE, revealRule: "remain-sealed" },
  "without reference": { ...DEFAULT_INPUT, showExteriorReference: false },
  "without labels": { ...DENSE, showLabels: false },
  "sealed without labels": { ...CHANGED, showLabels: false },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];

/** All inputs under the built-in themes, three unlike ones under extremes. */
export function getNames(themeName: string): InputName[] {
  return BUILT_IN.includes(themeName)
    ? (Object.keys(INPUTS) as InputName[])
    : ["dense", "changed", "without labels"];
}

/** The preset under each of its themes. */
export const { themeNames, makeElement, draw, getTheme } =
  makePresetStage<Input>({
    presetId: "sealed-handoff",
    Preset: SealedHandoff,
    inputSchema,
    themes: [
      // Curves that hardly move at first, or hardly move after that.
      ...Object.entries({
        "slow-start": [0.9, 0, 1, 0.4],
        "fast-start": [0, 0.9, 0.1, 1],
      }).map(([name, easing]) => {
        const steps = ["travel", "entrance"].map((step) => {
          return [step, { easing }];
        });
        return makeClassicTheme({
          name,
          semantic: { motion: Object.fromEntries(steps) },
        });
      }),
      // Every duration endless, and a stagger of endless times nothing.
      makeClassicTheme({
        name: "tempo-0-together",
        semantic: { motion: { tempo: 0, staggerScale: 0 } },
      }),
      makeClassicTheme({
        name: "clear-colors",
        semantic: { color: { elevated: "#ffffff40", surface: "#14202840" } },
      }),
    ],
  });

/** One drawn frame, read into its parts. */
export type HandoffFrame = {
  markup: string;
  /** Where the envelope's own coordinates start on the canvas. */
  offset: { x: number; y: number };
  /** How far each flap is folded in, by the tip of its triangle. */
  tips: { lower: number; side: number; top: number };
  /** Whether the brief is in the drawing without any of it showing. */
  isBriefHidden: boolean;
  /** Everything but a hidden brief. */
  visibleMarkup: string;
};

const NUMBER = "(-?[\\d.e-]+)";

function _getNumber({
  markup,
  pattern,
}: Readonly<{ markup: string; pattern: string }>): number | undefined {
  const match = markup.match(new RegExp(pattern));
  return match ? Number(match[1]) : undefined;
}

/** Takes the part with the brief out, as long as an empty clip hides it. */
function _getMarkupWithoutHiddenBrief(markup: string): string {
  return markup.replace(
    /<g clip-path="url\(#([^)]*)\)"><clipPath id="\1"><rect(?=[^>]* width="0")(?=[^>]* height="0")[^>]*><\/rect><\/clipPath><g data-brief-content=.*?(?=<g data-cover-progress=)/,
    "",
  );
}

/** Draws one frame and finds the envelope's pose in it. */
export function readFrame({
  frame,
  input,
  themeName,
}: Readonly<{
  frame: number;
  input: Input;
  themeName?: string;
}>): HandoffFrame {
  const markup = draw({ frame, input, themeName });
  assert.doesNotMatch(markup, /NaN|Infinity/, `f${frame}`);
  const place = markup.match(
    /data-envelope-body="handoff" transform="translate\(([^ ]+) ([^)]+)\)"/,
  );
  assert.ok(place, `f${frame}: no envelope`);
  const visibleMarkup = _getMarkupWithoutHiddenBrief(markup);
  return {
    markup,
    offset: { x: Number(place[1]), y: Number(place[2]) },
    tips: {
      lower: _getNumber({
        markup,
        pattern: `d="M0 266 L268 ${NUMBER} L536 266 z"`,
      })!,
      side: _getNumber({ markup, pattern: `d="M0 0 L${NUMBER} 133 L0 266 z` })!,
      top: _getNumber({ markup, pattern: `d="M0 0 L268 ${NUMBER} L536 0 z"` })!,
    },
    isBriefHidden: visibleMarkup !== markup,
    visibleMarkup,
  };
}

/** Leaves out what only ever takes paint away: clips along flaps, and masks. */
function _getMarkupWithoutCuts({
  visibleMarkup,
}: Readonly<HandoffFrame>): string {
  return visibleMarkup
    .replace(/ (?:clip-path|mask)="[^"]*"/g, "")
    .replace(/<mask .*?<\/mask>/g, "");
}

/** The visible paint, and what a flap or the address cuts out of it. */
export function getInk(frame: Readonly<HandoffFrame>): Ink[] {
  return getPaintedInkFromMarkup(_getMarkupWithoutCuts(frame));
}

/**
 * The free room between the painted outlines of the envelope and the tray, or
 * less than 0 where the one is painted over the other.
 */
export function getTrayGap(frame: Readonly<HandoffFrame>): number {
  const ink = getInk(frame);
  const tray = getUnion(
    ink.filter(({ data }) => {
      return "data-recipient-tray" in data;
    }),
  );
  const envelope = getUnion(
    ink.filter(({ data }) => {
      return "data-envelope-body" in data;
    }),
  );
  assert.ok(tray && envelope, "no tray or no envelope");
  return tray.top - envelope.bottom;
}

/** Each line of the brief in order, also where a flap covers it. */
export function getBriefTexts({
  frame,
  input,
}: Readonly<{ frame: HandoffFrame; input: Input }>): DrawnText[] {
  const { markup } = frame;
  const start = markup.indexOf("<g data-brief-content=");
  const brief = markup.slice(start, markup.indexOf("<g data-cover-progress="));
  const lines = brief.slice(0, brief.lastIndexOf("</text>") + 7);
  const place = `translate(${frame.offset.x} ${frame.offset.y})`;
  const { texts } = getDrawnStockPaintFromMarkup(
    `<svg><g transform="${place}">${lines}</g></g></g></svg>`,
  );
  assert.equal(texts.length, input.brief.length, "a line of the brief is gone");
  return texts;
}

/** What is cut out of the flaps under the address, and how much of it. */
export type Cutout = { box: Box; opacity: number };

/** The places the folded flaps are taken out of, under the address. */
export function getCutouts({
  markup,
  offset,
}: Readonly<HandoffFrame>): Cutout[] {
  const [, id, content] =
    markup.match(/<mask id="([^"]*)"[^>]*>(.*?)<\/mask>/) ?? [];
  if (id === undefined) {
    return [];
  }
  // All flaps are inside of what it cuts, and the cover under them is not.
  const flaps = markup.slice(markup.indexOf(`mask="url(#${id})"`));
  assert.ok(flaps.startsWith("mask="), "a mask that cuts nothing");
  assert.ok(flaps.includes('d="M0 266 L268'), "the lower flap is not cut");
  assert.ok(flaps.includes("data-final-flap"), "the top flap is not cut");
  assert.ok(!flaps.includes("data-opaque-cover"), "the cover is cut");
  return getPaintedInkFromMarkup(content)
    .filter(propEq("color", "black"))
    .map(({ left, top, right, bottom, opacity }) => {
      return {
        box: {
          left: left + offset.x,
          top: top + offset.y,
          right: right + offset.x,
          bottom: bottom + offset.y,
        },
        opacity,
      };
    });
}

/** Every word that shows. Only for frames without a flap on the brief. */
export function getTexts({
  visibleMarkup,
}: Readonly<HandoffFrame>): DrawnText[] {
  return getDrawnStockPaintFromMarkup(visibleMarkup).texts;
}

/** Registers one test per theme. */
export function testUnderEveryTheme(
  claim: string,
  check: (themeName: string) => void,
): void {
  themeNames.forEach((themeName) => {
    test(`${claim} under ${themeName}`, () => {
      check(themeName);
    });
  });
}
