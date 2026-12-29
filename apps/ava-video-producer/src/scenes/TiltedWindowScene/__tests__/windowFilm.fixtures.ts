/*
 * Draws frames of a storyboard with tilted windows and reads the text, the
 * windows and the opacity on them.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import fs from "node:fs";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cacheByMarkup } from "../../../../tests/helpers/cacheByMarkup/cacheByMarkup";
import {
  parseThemedMarkup,
  THEME_STYLE_ATTRIBUTE,
} from "../../../../tests/helpers/parseThemedMarkup/parseThemedMarkup";
import type { Storyboard } from "../../../storyboard/schema/schema";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
  VideoThemePatch,
  VideoThemeSource,
} from "../../../videoTheme/videoTheme.types";

// Loaded after the hooks register, so every renderer gets the test Remotion.
const { storyboardSchema, StoryboardTimeline } =
  await import("../../../storyboard/schema/schema");
const { ShotView } = await import("../../../storyboard/StoryFilm/ShotView");
const { makeThemePatchesFromTheme } =
  await import("../../../storyboard/StoryFilm/makeThemePatchesFromTheme/makeThemePatchesFromTheme");
const { VideoThemeScope } =
  await import("../../../videoTheme/VideoThemeScope/VideoThemeScope");
const { makeResolvedVideoThemeFromSource } =
  await import("../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource");
const { BUILT_IN_VIDEO_THEMES } =
  await import("../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments");
const { VideoThemeProvider } =
  await import("../../../videoTheme/VideoThemeProvider/VideoThemeProvider");
const { VideoThemeSnapshots } =
  await import("../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots");
const { TextLayout } = await import("../../layout/TextLayout");
const { getStoryboardTextFitReport } =
  await import("../../../showcase/textFit/getStoryboardTextFitReport");

type Style = Readonly<Record<string, string>>;

const CUT = '<hr data-cut=""/>';

/** The themes the app ships with. */
export const BUILT_IN_THEME_IDS = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
] as const;

/** A built-in theme with patches of its semantic video tokens on top. */
export function makeSource({
  themeId = "classic",
  semantic,
  patches = [],
}: Readonly<{
  themeId?: string;
  semantic?: Readonly<Record<string, unknown>>;
  patches?: readonly VideoThemePatch[];
}> = {}): VideoThemeSource {
  return {
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    scope: {
      overrideIds: [],
      patches: [
        ...patches,
        ...(semantic ? [{ other: { video: { semantic } } }] : []),
      ],
    },
  };
}

/** Parses a storyboard as the app does, after an optional change to it. */
export function readPlan({
  path,
  change = (raw) => {
    return raw;
  },
}: Readonly<{
  path: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw JSON
  change?: (raw: any) => unknown;
}>): Storyboard {
  const url = new URL(`../../../../storyboards/${path}.json`, import.meta.url);
  return storyboardSchema.parse(
    change(JSON.parse(fs.readFileSync(url, "utf8"))),
  );
}

type TimelineShot = ReturnType<typeof StoryboardTimeline.timeline>[number];

/** Sets the clock before its children draw: the frame hook reads a global. */
function _ShotFrame({
  frame,
  plan,
  shot,
}: Readonly<{
  frame: number;
  plan: Storyboard;
  shot: TimelineShot;
}>): ReactNode {
  (globalThis as { __testFrame?: number }).__testFrame = frame;
  return createElement(ShotView, {
    shot,
    frame: frame - shot.startFrame,
    width: plan.width,
    height: plan.height,
  });
}

function _getShotAtFrame({
  plan,
  frame,
}: Readonly<{ plan: Storyboard; frame: number }>): TimelineShot {
  return StoryboardTimeline.timeline(plan).find((shot) => {
    return frame >= shot.startFrame && frame < shot.endFrame;
  })!;
}

/** Draws frames of one shot inside its own field colors. */
function _drawShotMarkup({
  plan,
  shot,
  frames,
}: Readonly<{
  plan: Storyboard;
  shot: TimelineShot;
  frames: readonly number[];
}>): ReactNode {
  return createElement(VideoThemeScope, {
    key: `${shot.id}-${frames[0]}`,
    patches: makeThemePatchesFromTheme({ ...plan.theme, ...shot.theme }),
    children: frames.flatMap((frame, index) => {
      return [
        createElement("hr", { key: `cut-${index}`, "data-cut": "" }),
        createElement(_ShotFrame, { key: `frame-${index}`, frame, plan, shot }),
        createElement("hr", { key: `end-${index}`, "data-cut": "" }),
      ];
    }),
  });
}

/**
 * Draws film frames in the order given, inside one mounted theme, and returns
 * the markup of each. A theme takes long to resolve, so frames of one shot
 * that follow each other share one scope. The films drawn here only cut from
 * shot to shot, so one shot is on screen at a time.
 */
export function drawMarkup({
  plan,
  frames,
  source = makeSource(),
}: Readonly<{
  plan: Storyboard;
  frames: readonly number[];
  source?: VideoThemeSource;
}>): string[] {
  const runs = frames.reduce<Array<{ shot: TimelineShot; frames: number[] }>>(
    (found, frame) => {
      const shot = _getShotAtFrame({ plan, frame });
      const last = found.at(-1);
      if (last?.shot.id === shot.id) {
        last.frames.push(frame);
        return found;
      }
      found.push({ shot, frames: [frame] });
      return found;
    },
    [],
  );
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      children: runs.map((run) => {
        return _drawShotMarkup({ plan, ...run });
      }),
    }),
  )
    .split(CUT)
    .filter((_, index) => {
      // Every second piece is a picture, between two marks.
      return index % 2 === 1;
    })
    .map((markup) => {
      // An id depends on the place in the tree, not on the picture.
      return markup.replace(/window-blur-[A-Za-z0-9_-]+/g, "window-blur");
    });
}

/**
 * One film frame as a player draws it: the same tree on every frame of a shot,
 * so a tree that is already mounted is updated in place.
 */
export function makeFilmElement({
  plan,
  frame,
  source = makeSource(),
}: Readonly<{
  plan: Storyboard;
  frame: number;
  source?: VideoThemeSource;
}>): ReactElement {
  const shot = _getShotAtFrame({ plan, frame });
  return createElement(VideoThemeProvider, {
    source,
    children: createElement(VideoThemeScope, {
      key: shot.id,
      patches: makeThemePatchesFromTheme({ ...plan.theme, ...shot.theme }),
      children: createElement(_ShotFrame, { frame, plan, shot }),
    }),
  });
}

/** Draws film frames and parses each, keyed by frame. */
export function drawFrames(
  options: Readonly<Parameters<typeof drawMarkup>[0]>,
): Map<number, Element> {
  const markup = drawMarkup(options);
  return new Map(
    options.frames.map((frame, index) => {
      return [frame, parseThemedMarkup(markup[index]).body] as const;
    }),
  );
}

/** Draws one film frame and parses it. */
export function drawFrame({
  frame,
  ...options
}: Readonly<
  Omit<Parameters<typeof drawMarkup>[0], "frames"> & { frame: number }
>): Element {
  return drawFrames({ ...options, frames: [frame] }).get(frame)!;
}

/** Kept by the text of a style, which most elements share with many others. */
const _getStyleFromText = cacheByMarkup((text: string): Style => {
  return Object.freeze(
    Object.fromEntries(
      text
        .split(/;(?![^(]*\))/)
        .filter(Boolean)
        .map((rule) => {
          const colon = rule.indexOf(":");
          return [rule.slice(0, colon).trim(), rule.slice(colon + 1).trim()];
        }),
    ),
  );
});

/** The inline styles of one element, as they stand now. */
export function getStyle(element: Element): Style {
  return _getStyleFromText(
    element.getAttribute("style") ??
      element.getAttribute(THEME_STYLE_ATTRIBUTE) ??
      "",
  );
}

/** An element and everything around it, from the inside out. */
export function getAncestors(element: Element): Element[] {
  return element.parentElement
    ? [element, ...getAncestors(element.parentElement)]
    : [element];
}

/** How opaque an element is painted, with everything around it. */
export function getOpacity(element: Element): number {
  return getAncestors(element).reduce((product, ancestor) => {
    const { opacity, visibility } = getStyle(ancestor);
    return visibility === "hidden"
      ? 0
      : product * Math.min(1, Math.max(0, Number(opacity ?? 1)));
  }, 1);
}

/** Every element whose own text is exactly this. */
export function findText({
  root,
  text,
}: Readonly<{ root: Element; text: string }>): Element | undefined {
  return Array.from(root.querySelectorAll("*")).find((element) => {
    return element.children.length === 0 && element.textContent === text;
  });
}

/** How opaque a text is painted; 0 when it is not on the frame. */
export function getTextOpacity(
  options: Readonly<{ root: Element; text: string }>,
): number {
  const element = findText(options);
  return element ? getOpacity(element) : 0;
}

/** The frames of the windows on screen, in paint order. */
export function getWindows(root: Element): Element[] {
  return Array.from(root.querySelectorAll("*")).filter((element) => {
    return /translateZ\(/.test(getStyle(element).transform ?? "");
  });
}

/** How wide a line of text is painted, its theme's letter spacing included. */
export function getTextWidth({
  text,
  fontSize,
  role,
}: Readonly<{
  text: string;
  fontSize: number;
  role: Readonly<ResolvedTypeStyle>;
}>): number {
  const isMeasured = Boolean(
    TextLayout.measureTextRun({ text: "0", fontSize, role }),
  );
  const tracking = isMeasured ? 0 : Math.max(0, role.letterSpacing ?? 0);
  return (
    TextLayout.measureTextWidth({ text, fontSize, role }) +
    tracking * fontSize * Array.from(text).length
  );
}

/** A role with the letter spacing a text is painted with, whatever it names. */
export function getPaintedRole({
  element,
  role,
}: Readonly<{
  element: Element;
  role: Readonly<ResolvedTypeStyle>;
}>): ResolvedTypeStyle {
  const { "letter-spacing": spacing } = getStyle(element);
  return {
    ...role,
    letterSpacing: spacing ? Number.parseFloat(spacing) : undefined,
  };
}

/** The theme a source resolves to. */
export function getTheme(source: VideoThemeSource): ResolvedVideoTheme {
  return makeResolvedVideoThemeFromSource(source);
}

/** The text fit report of a plan under a built-in theme. */
export function getFitReport({
  plan,
  themeId,
}: Readonly<{ plan: Storyboard; themeId: string }>): ReturnType<
  typeof getStoryboardTextFitReport
> {
  return getStoryboardTextFitReport({
    plan,
    theme: VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId,
    }),
  });
}

/** The frames from one to another, a whole one or `step` apart. */
export function getFrameRange({
  from,
  to,
  step = 1,
}: Readonly<{ from: number; to: number; step?: number }>): number[] {
  return Array.from(
    { length: Math.round((to - from) / step) + 1 },
    (_, index) => {
      return from + index * step;
    },
  );
}
