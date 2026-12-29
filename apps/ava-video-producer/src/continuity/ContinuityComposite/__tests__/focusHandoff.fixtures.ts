/*
 * Draws film frames of the focus handoff study and reads what stands over the
 * interface on them, in stage pixels. The product itself is a stub that reports
 * its frame: its controls are the bounds measured on drawn frames below.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import { JSDOM } from "jsdom";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import study from "../../../../storyboards/explainers/study-focus-handoff.json";
import cursorTargets from "../../../avandar/cursor-targets.json";
import { measuredPath } from "../../../avandar/measuredPath";
import type {
  ResolvedVideoTheme,
  VideoThemePatch,
  VideoThemeSource,
} from "../../../videoTheme/videoTheme.types";
import type { ContinuityPlan } from "../../continuitySchema/continuitySchema";

// Loaded after the hooks register, so every renderer gets the test Remotion.
const { storyboardSchema } = await import("../../../storyboard/schema/schema");
const { makeResolvedVideoThemeFromLibrary } =
  await import("../../../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary");
const { BUILT_IN_VIDEO_THEMES } =
  await import("../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments");
const { VideoThemeProvider } =
  await import("../../../videoTheme/VideoThemeProvider/VideoThemeProvider");
const { ContinuityScene } =
  await import("../../ContinuityScene/ContinuityScene");
const { ContinuityThemePlans } =
  await import("../../ContinuityThemePlans/ContinuityThemePlans");

/** A rectangle in stage pixels. */
export type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};
/** The study fitted to a theme, the way the players and the export do it. */
export type Handoff = {
  plan: ContinuityPlan;
  theme: ResolvedVideoTheme;
  source: VideoThemeSource;
};
type Shown = Rect & Readonly<{ opacity: number }>;
/** One drawn film frame. */
export type HandoffFrame = {
  /** The drawn scene itself. */
  root: ParentNode;
  /** The product's own frame. */
  productFrame: number | undefined;
  /** Pictures with their labels, in any pose. */
  pictures: ReadonlyArray<Shown & { element: Element }>;
  /** Still pictures' cards in the drawn scene, seen or not. */
  numCards: number;
  spotlights: readonly Shown[];
  /** Outlines the bracket treatment draws. */
  outlines: readonly Shown[];
  /** Hand-drawn marks the plan authors. */
  annotations: readonly Rect[];
  connectors: number;
};

/** Film frame on which the interface's beat starts. */
export const BEAT_START = 150;
/** Film frames before the product's own first frame. */
export const PRODUCT_START = 210;
/** The pointer's drawn size at rest, from its hotspot. */
const POINTER = { x: -12, y: -12, width: 44, height: 48 };
/** The interface's controls while the pictures stand, from drawn frames. */
export const CONTROLS = {
  allowManualEdit: { x: 502, y: 198, width: 143, height: 20 },
  oneValue: { x: 505, y: 237, width: 67, height: 25 },
  everyValue: { x: 579, y: 237, width: 63, height: 25 },
  rule: { x: 502, y: 285, width: 822, height: 56 },
  ruleSelect: { x: 502, y: 305, width: 822, height: 36 },
  addField: { x: 502, y: 461, width: 822, height: 36 },
  manualFields: { x: 477, y: 401, width: 872, height: 121 },
  evidenceBadge: { x: 32, y: 784, width: 434, height: 40 },
  titleBadge: { x: 1342, y: 784, width: 226, height: 40 },
  caption: { x: 0, y: 840, width: 1600, height: 160 },
} as const satisfies Record<string, Readonly<Rect>>;

const PARSER = new new JSDOM().window.DOMParser();
const CUT = '<hr data-cut=""/>';

/** Parses the study after an optional change, then fits it to a theme. */
export function makeHandoff({
  themeId = "classic",
  patches = [],
  change,
  storyboard = study,
}: Readonly<{
  themeId?: string;
  patches?: readonly VideoThemePatch[];
  /** Changes the storyboard's interface beat, before it is validated. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw JSON
  change?: (content: any, props: any) => void;
  /** The storyboard to draw instead of the study. */
  storyboard?: object;
}> = {}): Handoff {
  const raw = structuredClone(storyboard) as typeof study;
  const { props } = raw.shots[0];
  change?.(props.beats[1].content, props);
  const source: VideoThemeSource = {
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    scope: { patches },
  };
  const theme = makeResolvedVideoThemeFromLibrary(source);
  const [shot] = storyboardSchema.parse(
    ContinuityThemePlans.fromVideoTheme({
      plan: storyboardSchema.parse(raw),
      theme,
    }),
  ).shots;
  if (shot.scene !== "continuity") {
    throw new Error("The study is a continuity shot");
  }
  return { plan: shot.props, theme, source };
}

function _makeScene({
  handoff: { plan },
  frame,
}: Readonly<{ handoff: Handoff; frame: number }>): ReactElement {
  return createElement(ContinuityScene, {
    plan,
    frame,
    productScene: (product) => {
      return createElement("div", { "data-product-frame": product.frame });
    },
  });
}

/** The whole scene on one film frame, for a tree that stays mounted. */
export function makeHandoffElement({
  handoff,
  frame,
}: Readonly<{ handoff: Handoff; frame: number }>): ReactElement {
  Object.assign(globalThis, { __testFrame: frame });
  return createElement(VideoThemeProvider, {
    source: handoff.source,
    element: "none",
    children: _makeScene({ handoff, frame }),
  });
}

function _readShown(element: Element): Shown {
  const { style } = element as HTMLElement;
  const [x, y, width, height] = (
    ["left", "top", "width", "height"] as const
  ).map((side) => {
    return Number.parseFloat(style[side]);
  });
  return { x, y, width, height, opacity: Number(style.opacity || 1) };
}

function _isShown({ opacity }: Readonly<Shown>): boolean {
  return opacity > 0;
}

/** Reads a frame that is already drawn, for example by a mounted tree. */
export function readHandoffFrame(root: ParentNode): HandoffFrame {
  const list = (selector: string) => {
    return Array.from(root.querySelectorAll(selector));
  };
  const product = root.querySelector("[data-product-frame]");
  return {
    root,
    productFrame: product
      ? Number(product.getAttribute("data-product-frame"))
      : undefined,
    pictures: list(".floatingDiagram, .stillDiagram")
      .map((element) => {
        return { ..._readShown(element), element };
      })
      .filter(_isShown),
    numCards: list(".stillDiagram").length,
    spotlights: list(".diagramSpotlightRoot").map(_readShown).filter(_isShown),
    outlines: list(".diagramOutlineRoot").map(_readShown).filter(_isShown),
    annotations: list(".continuityAnnotationRoot").map((element) => {
      const size = Array.from(element.querySelectorAll("div")).at(-1)!;
      const { x, y } = _readShown(element);
      const { width, height } = _readShown(size);
      return { x, y, width, height };
    }),
    connectors: list(".connectorLine").length,
  };
}

/** Sets the clock before its scene draws, as the frame hook reads a global. */
function _FilmFrame({
  handoff,
  frame,
}: Readonly<{ handoff: Handoff; frame: number }>): ReactElement {
  Object.assign(globalThis, { __testFrame: frame });
  return _makeScene({ handoff, frame });
}

/** Draws film frames of one plan. A theme resolves slowly, so they share it. */
export function drawHandoff({
  handoff,
  frames,
}: Readonly<{
  handoff: Handoff;
  frames: readonly number[];
}>): HandoffFrame[] {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: handoff.source,
      element: "none",
      children: frames.flatMap((frame) => {
        return [
          createElement("hr", { key: `cut-${frame}`, "data-cut": "" }),
          createElement(_FilmFrame, { key: frame, handoff, frame }),
        ];
      }),
    }),
  );
  return markup
    .split(CUT)
    .slice(1)
    .map((drawn) => {
      return readHandoffFrame(PARSER.parseFromString(drawn, "text/html"));
    });
}

/** A label of a picture's artwork that its crop shows, in stock units. */
export type CroppedText = {
  words: string;
  x: number;
  y: number;
  fontSize: number;
};

/** The labels a picture shows inside its crop, by where they start. */
export function listCroppedTexts(picture: Element): CroppedText[] {
  const [left, top, width, height] = picture
    .querySelector("svg[viewBox]")!
    .getAttribute("viewBox")!
    .split(" ")
    .map(Number);
  return Array.from(picture.querySelectorAll("text[aria-label]"))
    .map((text) => {
      const [x, y, fontSize] = ["x", "y", "font-size"].map((name) => {
        return Number(text.getAttribute(name));
      });
      return { words: text.getAttribute("aria-label")!, x, y, fontSize };
    })
    .filter(({ x, y }) => {
      return x >= left && x <= left + width && y >= top && y <= top + height;
    });
}

/** How far two rectangles overlap on each axis. Both above 0 is a collision. */
export function getOverlap(
  a: Readonly<Rect>,
  b: Readonly<Rect>,
): { x: number; y: number } {
  return {
    x: Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
    y: Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
  };
}

/** Whether one rectangle covers all of another. */
export function isAround(
  outer: Readonly<Rect>,
  inner: Readonly<Rect>,
): boolean {
  return (
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    outer.x + outer.width >= inner.x + inner.width &&
    outer.y + outer.height >= inner.y + inner.height
  );
}

/** Frames from one to another, both included, a step apart. */
export function listFilmFrames({
  from,
  to,
  step = 1,
}: Readonly<{ from: number; to: number; step?: number }>): number[] {
  return Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => {
    return from + i * step;
  });
}

/** Where the pointer goes in the mapping feature, as product frames. */
export function listPointerKeys(): ReturnType<typeof measuredPath> {
  return measuredPath({ beats: cursorTargets["attribute-mapping"] });
}

/** The area the pointer sweeps between two film frames. */
export function getPointerSweep({
  from,
  to,
}: Readonly<{ from: number; to: number }>): Rect {
  const keys = listPointerKeys();
  const last = keys.findIndex(({ at }) => {
    return at + PRODUCT_START >= to;
  });
  // It may still be on its way from the last target it left.
  const first = keys.filter(({ at }) => {
    return at + PRODUCT_START <= from;
  }).length;
  const reached = keys.slice(Math.max(0, first - 1), last + 1);
  const [left, right] = [Math.min, Math.max].map((pick) => {
    return pick(
      ...reached.map(({ x }) => {
        return x;
      }),
    );
  });
  const [top, bottom] = [Math.min, Math.max].map((pick) => {
    return pick(
      ...reached.map(({ y }) => {
        return y;
      }),
    );
  });
  return {
    x: left + POINTER.x,
    y: top + POINTER.y,
    width: right - left + POINTER.width,
    height: bottom - top + POINTER.height,
  };
}
