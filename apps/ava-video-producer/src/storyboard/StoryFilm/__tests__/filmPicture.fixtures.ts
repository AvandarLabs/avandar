/*
 * Draws whole film frames, transitions included, and reads the two shots of a
 * handover on them.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import { toRgba } from "@mantine/core";
import { JSDOM } from "jsdom";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getAncestors,
  getOpacity,
  getStyle,
  makeSource,
} from "../../../scenes/TiltedWindowScene/__tests__/windowFilm.fixtures";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";
import type { Storyboard } from "../../schema/schema";

// Loaded after the hooks register, so every renderer gets the test Remotion.
const { StoryFilmPicture } = await import("../StoryFilmPicture");
const { TextContrast } =
  await import("../../../videoTheme/TextContrast/TextContrast");
const { VideoThemeProvider } =
  await import("../../../videoTheme/VideoThemeProvider/VideoThemeProvider");

const PARSER = new new JSDOM().window.DOMParser();
const CUT = '<hr data-cut=""/>';

/** Sets the clock before its children draw: the frame hook reads a global. */
function _FilmFrame({
  plan,
  frame,
}: Readonly<{ plan: Storyboard; frame: number }>): ReactNode {
  (globalThis as { __testFrame?: number }).__testFrame = frame;
  return createElement(StoryFilmPicture, { plan, frame });
}

/** One film frame as a player draws it, for a tree that stays mounted. */
export function makeFilmPicture({
  plan,
  frame,
  source = makeSource(),
}: Readonly<{
  plan: Storyboard;
  frame: number;
  source?: VideoThemeSource;
}>): ReactElement {
  return createElement(VideoThemeProvider, {
    source,
    children: createElement(_FilmFrame, { plan, frame }),
  });
}

/**
 * Draws film frames inside one mounted theme, which takes long to resolve,
 * and parses each, keyed by frame.
 */
export function drawFilm({
  plan,
  frames,
  source = makeSource(),
}: Readonly<{
  plan: Storyboard;
  frames: readonly number[];
  source?: VideoThemeSource;
}>): Map<number, Element> {
  const pictures = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      children: frames.flatMap((frame, index) => {
        return [
          createElement("hr", { key: `cut-${index}`, "data-cut": "" }),
          createElement(_FilmFrame, { key: `frame-${index}`, plan, frame }),
        ];
      }),
    }),
  )
    .split(CUT)
    .slice(1);
  return new Map(
    frames.map((frame, index) => {
      return [
        frame,
        PARSER.parseFromString(pictures[index], "text/html").body,
      ] as const;
    }),
  );
}

/** The shots on one film frame. The incoming one lies on top. */
export function getShotLayers(root: Element): {
  incoming: Element;
  outgoing: Element | undefined;
} {
  // The film and every shot fill the frame with a field, in a theme scope.
  const [, ...layers] = Array.from(root.querySelectorAll("div")).filter(
    (element) => {
      const { position, width, background } = getStyle(element);
      return position === "absolute" && width === "100%" && background;
    },
  );
  return { incoming: layers.at(-1)!, outgoing: layers.at(-2) };
}

/** Whether something is painted away from its place, as in an entrance. */
function _isShifted(element: Element): boolean {
  return getAncestors(element).some((ancestor) => {
    const [, shift = ""] =
      /^translate[XY]?\(([^)]*)\)/.exec(getStyle(ancestor).transform ?? "") ??
      [];
    return shift.split(",").some((length) => {
      return Math.abs(Number.parseFloat(length || "0")) > 0;
    });
  });
}

/** Whether a word still waits wholly behind the mask it rises out of. */
function _isMasked(element: Element): boolean {
  const { transform = "" } = getStyle(element);
  const [, shift = "0"] = /^translateY\((-?[\d.]+)%\)$/.exec(transform) ?? [];
  return Number(shift) >= 100;
}

/** Every piece of text painted in a part of a frame, and how. */
export function getPaintedTexts(
  part: Element,
): Array<{ element: Element; text: string; isComplete: boolean }> {
  return Array.from(part.querySelectorAll("*")).flatMap((element) => {
    const text = element.textContent;
    const opacity = getOpacity(element);
    return element.children.length === 0 &&
      text &&
      opacity > 0 &&
      !_isMasked(element)
      ? [
          {
            element,
            text,
            isComplete: opacity === 1 && !_isShifted(element),
          },
        ]
      : [];
  });
}

/** The texts of a part of a frame that stand complete, in reading order. */
export function getCompleteTexts(part: Element): string[] {
  return getPaintedTexts(part).flatMap(({ text, isComplete }) => {
    return isComplete ? [text] : [];
  });
}

/**
 * A drawn part of a frame as text to compare, without the part of an id that
 * depends on the place in the tree.
 */
export function getPicture(part: Element): string {
  return part.innerHTML.replace(/window-blur-[A-Za-z0-9_-]+/g, "window-blur");
}

/** Whether two parts of frames are the same picture. */
export function isSamePicture({
  first,
  second,
}: Readonly<{ first: Element; second: Element }>): boolean {
  // Compared here, because a failed comparison of markup prints all of it.
  return getPicture(first) === getPicture(second);
}

/** The color a text is painted in, its own or the one it inherits. */
export function getTextColor(element: Element): string {
  return getAncestors(element)
    .map(getStyle)
    .find((style) => {
      return style.color;
    })!.color;
}

/** A color as painted on a surface it may let through. */
function _getOpaqueColor({
  color,
  surface,
}: Readonly<{ color: string; surface: string }>): string {
  const [, mixed = color, share = "100"] =
    /^color-mix\(in srgb, (.+) ([\d.]+)%, transparent\)$/.exec(color) ?? [];
  const [ink, behind] = [toRgba(mixed), toRgba(surface)];
  const alpha = (ink.a * Number(share)) / 100;
  const channels = (["r", "g", "b"] as const).map((channel) => {
    return Math.round(alpha * ink[channel] + (1 - alpha) * behind[channel])
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/** The contrast of a text with whatever is painted right behind it. */
export function getTextContrast(element: Element): number {
  const surface = getAncestors(element)
    .map(getStyle)
    .find((style) => {
      return style.background;
    })!.background;
  return TextContrast.getContrastRatioFromColors({
    foreground: _getOpaqueColor({ color: getTextColor(element), surface }),
    background: surface,
  });
}
