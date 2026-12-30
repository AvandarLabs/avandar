import assert from "node:assert/strict";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
  type StockThemeExtreme,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  makeVideoMotionFromTokens,
  type VideoMotion,
} from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { PortableWorkTransfer } from "../PortableWorkTransfer";
import { DEFAULT_INPUT, FIXTURES } from "../PortableWorkTransfer.fixtures";
import { inputSchema, type Input } from "../PortableWorkTransfer.schema";
import type { VideoThemeSource } from "../../../../videoTheme/videoTheme.types";

/** An axis-aligned box in canvas units. */
export type Box = { left: number; top: number; right: number; bottom: number };

/** One copy as a frame paints it: its card and the part a clip leaves. */
export type DrawnCopy = {
  id: string;
  card: Box;
  /** Undefined when nothing of the card is painted. */
  ink: Box | undefined;
};

/** The moving parts of one drawn frame. */
export type TransferFrame = {
  folio: Box;
  /** Undefined while no cover is painted. */
  cover: Box | undefined;
  copies: DrawnCopy[];
  originals: Array<{ id: string; card: Box }>;
  hand: { x: number; y: number; contactId: string | undefined };
  sourceBench: Box;
  destinationBench: Box;
};

const DENSE = FIXTURES[2].input;

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  awaiting: { ...DEFAULT_INPUT, transferState: "awaiting-open" },
  one: { ...DEFAULT_INPUT, artifacts: DEFAULT_INPUT.artifacts.slice(0, 1) },
  dense: DENSE,
  "dense-tabs-off": { ...DENSE, showIdentityTabs: false },
  "dense-awaiting": { ...DENSE, transferState: "awaiting-open" },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

function _makeClassicRow({
  name,
  motion,
}: Readonly<{
  name: string;
  motion: Readonly<Record<string, unknown>>;
}>): StockThemeExtreme {
  return {
    name,
    themeId: "classic",
    patches: [{ other: { video: { semantic: { motion } } } }],
  };
}

const THEME_ROWS: StockThemeExtreme[] = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  // A theme may set any line height, in either kind of font.
  ...[
    { themeId: "classic", lineHeight: 12 },
    { themeId: "inter-studio", lineHeight: 2.4 },
    { themeId: "inter-studio", lineHeight: 3.5 },
    { themeId: "inter-studio", lineHeight: 12 },
  ].map(({ themeId, lineHeight }) => {
    const text = { graphic: { data: { lineHeight } } };
    return {
      name: `${themeId}-line-height-${lineHeight}`,
      themeId,
      patches: [{ other: { video: { semantic: { text } } } }],
    };
  }),
  {
    name: "heavy-tall-lines",
    themeId: "classic",
    patches: [
      {
        other: {
          video: {
            semantic: {
              stroke: { scale: 3 },
              text: { graphic: { data: { lineHeight: 3.5 } } },
            },
          },
        },
      },
    ],
  },
  // A curve that swings past both ends, at tempos in and beyond the range.
  ...[0.8, 1, 1.5, 2.2, 2.5].map((tempo) => {
    return _makeClassicRow({
      name: `swinging-travel-${tempo}`,
      motion: { tempo, travel: { easing: [1 / 3, 2, 2 / 3, 2] } },
    });
  }),
  _makeClassicRow({
    name: "slowest-everything",
    motion: {
      tempo: 0.8,
      staggerScale: 3,
      loopFade: { graphic: 30 },
      travel: { easing: [0.25, 2, 0.75, -1] },
    },
  }),
];

/** The theme each name draws with, extremes included. */
export const THEME_SOURCES: Readonly<Record<string, VideoThemeSource>> =
  Object.fromEntries(
    THEME_ROWS.map((extreme) => {
      return [
        extreme.name,
        makeVideoThemeSourceFromStockThemeExtreme({
          extreme,
          presetId: "portable-work-transfer",
        }),
      ];
    }),
  );

/** The motion a named theme gives the transfer. */
export function getMotionFromThemeName(themeName: string): VideoMotion {
  const theme = makeResolvedVideoThemeFromSource(THEME_SOURCES[themeName]);
  return makeVideoMotionFromTokens(theme.semantic.motion);
}

type StageOptions = { frame: number; input: Input; themeName?: string };

/** One frame's element under a named theme, for a tree a test mounts. */
export function makeTransferElement({
  frame,
  input,
  themeName = "classic",
}: Readonly<StageOptions>): ReactElement {
  return createElement(VideoThemeProvider, {
    source: THEME_SOURCES[themeName],
    element: "none",
    children: createElement(PortableWorkTransfer, {
      frame,
      input: inputSchema.parse(input),
      accent: "#51a7ff",
      id: "transfer",
    }),
  });
}

/** Draws one frame on its own, under Classic unless a theme is named. */
export function drawTransfer(options: Readonly<StageOptions>): string {
  return renderToStaticMarkup(
    createElement("svg", {}, makeTransferElement(options)),
  );
}

function _getNumber({
  element,
  name,
}: Readonly<{ element: string; name: string }>): number {
  const value = element.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
  assert.ok(value !== undefined, `${name} is missing on ${element}`);
  return Number(value);
}

function _getRectBox(element: string): Box {
  const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => {
    return _getNumber({ element, name });
  });
  return { left: x, top: y, right: x + width, bottom: y + height };
}

function _getElement({
  markup,
  pattern,
}: Readonly<{ markup: string; pattern: RegExp }>): string {
  const element = markup.match(pattern)?.[0];
  assert.ok(element, `${pattern} is missing`);
  return element;
}

function _getBench({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): Box {
  const [, left, top, right] =
    markup.match(
      new RegExp(
        `data-${marker}="true"[^>]*? d="M([\\d.]+) ([\\d.]+) H([\\d.]+)`,
      ),
    ) ??
    markup.match(
      new RegExp(
        `d="M([\\d.]+) ([\\d.]+) H([\\d.]+)[^>]*data-${marker}="true"`,
      ),
    ) ??
    [];
  assert.ok(left, `${marker} is missing`);
  return {
    left: Number(left),
    top: Number(top),
    right: Number(right),
    bottom: Number(top),
  };
}

/** The part of a card its clip leaves, or undefined when nothing is left. */
function _getInk({
  card,
  clip,
}: Readonly<{ card: Box; clip: Box | undefined }>): Box | undefined {
  if (!clip) {
    return card;
  }
  const ink = {
    left: Math.max(card.left, clip.left),
    top: Math.max(card.top, clip.top),
    right: Math.min(card.right, clip.right),
    bottom: Math.min(card.bottom, clip.bottom),
  };
  return ink.left < ink.right && ink.top < ink.bottom ? ink : undefined;
}

function _getClips(markup: string): Map<string, Box> {
  return new Map(
    [...markup.matchAll(/<clipPath id="([^"]*)"[^>]*>(<rect [^>]*>)/g)].map(
      ([, id, rect]) => {
        return [id, _getRectBox(rect)];
      },
    ),
  );
}

function _getCopies(markup: string): DrawnCopy[] {
  const clips = _getClips(markup);
  return [
    ...markup.matchAll(
      /<g([^>]*)><g data-transfer-copy="([^"]*)">(<rect [^>]*>)/g,
    ),
  ].map(([, group, id, rect]) => {
    const card = _getRectBox(rect);
    const clipId = group.match(/clip-path="url\(#([^)]*)\)"/)?.[1];
    assert.ok(!clipId || clips.has(clipId), `${clipId} names no clip`);
    const isPainted = !group.includes('opacity="0"');
    return {
      id,
      card,
      ink: isPainted
        ? _getInk({ card, clip: clipId ? clips.get(clipId) : undefined })
        : undefined,
    };
  });
}

/** The markup of a group from its start to its own closing tag. */
function _getGroup({
  markup,
  start,
}: Readonly<{ markup: string; start: number }>): string {
  const tags = [...markup.slice(start).matchAll(/<(\/?)g\b[^>]*>/g)];
  const depths = tags.reduce<number[]>((all, [, closing]) => {
    return [...all, (all.at(-1) ?? 0) + (closing ? -1 : 1)];
  }, []);
  const last = tags[depths.indexOf(0)];
  return markup.slice(start, start + last.index + last[0].length);
}

/** One text, and the clip it is seen through if there is one. */
type ClippedText = { text: DrawnText; clip: Box | undefined };

/** The names and IDs of the copies, without those of a copy left unpainted. */
export function getCopyTextsFromMarkup(markup: string): ClippedText[] {
  const clips = _getClips(markup);
  return [...markup.matchAll(/<g([^>]*)>(?=<g data-transfer-copy=)/g)].flatMap(
    ({ 0: tag, 1: group, index }) => {
      if (group.includes('opacity="0"')) {
        return [];
      }
      const card = _getGroup({ markup, start: index + tag.length });
      const clipId = group.match(/clip-path="url\(#([^)]*)\)"/)?.[1];
      return getDrawnStockPaintFromMarkup(`<svg>${card}</svg>`).texts.map(
        (text) => {
          return { text, clip: clipId ? clips.get(clipId) : undefined };
        },
      );
    },
  );
}

/** The names and IDs on the folio's cover, under any clip they share. */
export function getCoverTextsFromMarkup(markup: string): ClippedText[] {
  const start = markup.indexOf('<g><rect data-folio="one"');
  const folio = _getGroup({ markup, start }).slice(0, -"</g>".length);
  const cover = folio.slice(folio.indexOf("<rect data-folio-cover="));
  const clip = [..._getClips(cover).values()].at(0);
  const unclipped = cover.replace(/ clip-path="[^"]*"/g, "");
  return getDrawnStockPaintFromMarkup(`<svg>${unclipped}</svg>`).texts.map(
    (text) => {
      return { text, clip };
    },
  );
}

/** Reads the folio, copies, hand and benches out of one smooth-line frame. */
export function getTransferFrameFromMarkup(markup: string): TransferFrame {
  const cover = _getElement({
    markup,
    pattern: /<rect data-folio-cover[^>]*>/,
  });
  const hand = _getElement({
    markup,
    pattern: /<circle data-owner-hand[^>]*>/,
  });
  const coverBox = _getRectBox(cover);
  const isCovering =
    !cover.includes('opacity="0"') && coverBox.right > coverBox.left;
  return {
    folio: _getRectBox(
      _getElement({ markup, pattern: /<rect data-folio="one"[^>]*>/ }),
    ),
    cover: isCovering ? coverBox : undefined,
    copies: _getCopies(markup),
    originals: [
      ...markup.matchAll(/<g data-original="([^"]*)">(<rect [^>]*>)/g),
    ].map(([, id, rect]) => {
      return { id, card: _getRectBox(rect) };
    }),
    hand: {
      x: _getNumber({ element: hand, name: "cx" }),
      y: _getNumber({ element: hand, name: "cy" }),
      contactId: hand.match(/ data-hand-contact="([^"]*)"/)?.[1],
    },
    sourceBench: _getBench({ markup, marker: "source-bench" }),
    destinationBench: _getBench({ markup, marker: "destination-bench" }),
  };
}

/** Quarter frames from one frame to another, both included. */
export function getQuarterFrames({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  return Array.from({ length: (to - from) * 4 + 1 }, (_, index) => {
    return from + index / 4;
  });
}

/** Whether one box lies inside another, edges included. */
export function isInside({
  inner,
  outer,
}: Readonly<{ inner: Box; outer: Box }>): boolean {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

/** Free space between two boxes, negative when they overlap. */
export function getBoxGap(first: Box, second: Box): number {
  return Math.max(
    first.left - second.right,
    second.left - first.right,
    first.top - second.bottom,
    second.top - first.bottom,
  );
}
