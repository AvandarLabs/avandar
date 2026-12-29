/*
 * Draws the studies whose transitions hand a stage body over, and measures
 * their diagrams in stage pixels. A product beat is drawn as a stand-in that
 * names its frame. Import it after the Remotion test hooks.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  type DrawnStockPaint,
  getDrawnStockPaintFromMarkup,
} from "../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { MotionSettings } from "../../../motion-components/MotionSettings/MotionSettings";
import { storyboardSchema } from "../../../storyboard/schema/schema";
import { makeResolvedVideoThemeFromLibrary } from "../../../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { ContinuityGraphicObjects } from "../../camera/ContinuityGraphicObjects/ContinuityGraphicObjects";
import { getReleasedContentFromBeat } from "../../ContinuityBeatView/getReleasedContentFromBeat";
import { ContinuityThemePlans } from "../../ContinuityThemePlans/ContinuityThemePlans";
import { ContinuityTimeline } from "../../ContinuityTimeline/ContinuityTimeline";
import { getContinuityTokenAnchor } from "../../ContinuityToken/getContinuityTokenAnchor";
import { ContinuityScene } from "../ContinuityScene";
import { getContinuityBeatTransition } from "../getContinuityBeatTransition";
import type { Storyboard } from "../../../storyboard/schema/schema";
import type {
  ResolvedVideoTheme,
  VideoThemePatch,
  VideoThemeSource,
} from "../../../videoTheme/videoTheme.types";
import type {
  ContinuityBeat,
  ContinuityPlan,
} from "../../continuitySchema/continuitySchema";
import type { ReactElement } from "react";

/** A study fitted to its theme, the way the players and the export do it. */
export type StudyScene = {
  plan: ContinuityPlan;
  theme: ResolvedVideoTheme;
  /** What a provider needs to draw in that theme. */
  source: VideoThemeSource;
  /** The part of the stage around the diagrams, as the scene draws it. */
  graphicInset: Readonly<{ x: number; top: number; bottom: number }>;
  /** The film frame on which the second beat starts. */
  start: number;
  /** Frames the two beats overlap. */
  overlap: number;
};
/** Bounds in stage pixels, or in a diagram's own units before projection. */
export type Bounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
type BeatFrame = {
  scene: StudyScene;
  beatIndex: number;
  beatFrame: number;
};
/** What a variant changes in a study's storyboard, over its authored values. */
export type StudyChanges = {
  cameraMotion?: boolean;
  /** Fields of the second beat's transition. */
  transition?: object;
  /** Fields of the first and second diagrams' input. */
  outgoingInput?: object;
  incomingInput?: object;
  /** The first and second beats' whole camera tracks. */
  outgoingCamera?: readonly object[];
  incomingCamera?: readonly object[];
};

/** Every overlap a study has to survive, as its transition authors it. */
export const STUDY_OVERLAPS = [
  { name: "24 frames", transition: {}, overlap: 24 },
  { name: "36 frames", transition: { frames: 36 }, overlap: 36 },
  { name: "half speed", transition: { motion: { speed: 0.5 } }, overlap: 48 },
  { name: "double speed", transition: { motion: { speed: 2 } }, overlap: 12 },
  {
    name: "36 frames at half speed",
    transition: { frames: 36, motion: { speed: 0.5 } },
    overlap: 72,
  },
] as const;

function _getPlan(storyboard: Storyboard): ContinuityPlan {
  const [shot] = storyboard.shots;
  if (shot.scene !== "continuity") {
    throw new Error("The study is a continuity shot");
  }
  return shot.props;
}

/** A beat with its diagram's input, and maybe its camera, changed. */
function _changeDiagram({
  beat,
  input,
  camera,
}: Readonly<{
  beat: ContinuityBeat;
  input?: object;
  camera?: readonly object[];
}>): object {
  const { content } = beat;
  if (!input && !camera) {
    return beat;
  }
  if (content.kind !== "stock") {
    throw new Error("Only a stock diagram has an input and a camera");
  }
  const { request } = content;
  return {
    ...beat,
    content: {
      ...content,
      camera: camera ?? content.camera,
      request: { ...request, input: { ...request.input, ...input } },
    },
  };
}

/** A study's storyboard with a variant's changes, validated like any other. */
function _parseStudy({
  study,
  changes,
  overlap,
}: Readonly<{
  study: object;
  changes: StudyChanges;
  overlap: number;
}>): Storyboard {
  const storyboard = storyboardSchema.parse(structuredClone(study));
  const plan = _getPlan(storyboard);
  const [outgoing, incoming] = plan.beats;
  const beats = [
    _changeDiagram({
      beat: outgoing,
      input: changes.outgoingInput,
      camera: changes.outgoingCamera,
    }),
    {
      ..._changeDiagram({
        beat: incoming,
        input: changes.incomingInput,
        camera: changes.incomingCamera,
      }),
      transition: { ...incoming.transition, ...changes.transition },
    },
  ];
  const { cameraMotion = plan.cameraMotion } = changes;
  return storyboardSchema.parse({
    ...storyboard,
    shots: [
      {
        ...storyboard.shots[0],
        durationInFrames: outgoing.duration + incoming.duration - overlap,
        props: { ...plan, cameraMotion, beats },
      },
    ],
  });
}

/**
 * The insets a scene draws its diagrams with: its own `--video-*` variables
 * where it sets some, and the theme's otherwise.
 */
function _getDrawnInset({
  scene,
  theme,
}: Readonly<{
  scene: Pick<StudyScene, "plan" | "source">;
  theme: ResolvedVideoTheme;
}>): StudyScene["graphicInset"] {
  const markup = renderToStaticMarkup(makeSceneElement({ scene, frame: 0 }));
  const { graphicInset } = theme.semantic.layout.stage;
  const [x, top, bottom] = (["x", "top", "bottom"] as const).map((side) => {
    const variable = `--video-layout-stage-graphic-inset-${side}`;
    const drawn = new RegExp(`${variable}:(-?[\\d.]+)`).exec(markup)?.[1];
    return drawn === undefined ? (graphicInset[side] ?? 0) : Number(drawn);
  });
  return { x, top, bottom };
}

type MakeStudySceneOptions = {
  study: object;
  changes?: StudyChanges;
  /** A built-in theme, and patches over it. */
  themeId?: string;
  patches?: readonly VideoThemePatch[];
  /** Frames the changed transition overlaps, which set the film's length. */
  overlap?: number;
};

/** Parses a study with a variant's changes, then fits it to a theme. */
export function makeStudyScene({
  study,
  changes = {},
  themeId = "classic",
  patches = [],
  overlap = 24,
}: Readonly<MakeStudySceneOptions>): StudyScene {
  const source: VideoThemeSource = {
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    scope: { patches },
  };
  const theme = makeResolvedVideoThemeFromLibrary(source);
  const plan = _getPlan(
    storyboardSchema.parse(
      ContinuityThemePlans.fromVideoTheme({
        plan: _parseStudy({ study, changes, overlap }),
        theme,
      }),
    ),
  );
  const [first, second] = ContinuityTimeline.getContinuityTimeline(plan.beats);
  return {
    plan,
    theme,
    source,
    graphicInset: _getDrawnInset({ scene: { plan, source }, theme }),
    start: second.start,
    overlap: first.end - second.start,
  };
}

/** The whole scene on one film frame, for a static or a mounted tree. */
export function makeSceneElement({
  scene: { plan, source },
  frame,
}: Readonly<{
  scene: Pick<StudyScene, "plan" | "source">;
  frame: number;
}>): ReactElement {
  Object.assign(globalThis, { __testFrame: frame });
  return createElement(VideoThemeProvider, {
    source,
    element: "none",
    children: createElement(ContinuityScene, {
      plan,
      frame,
      productScene: ({ feature, frame: productFrame }) => {
        return createElement("div", {
          "data-product-scene": feature,
          "data-product-frame": productFrame,
        });
      },
    }),
  });
}

/** A beat's diagram on one of its frames, without the camera around it. */
export function drawDiagram({
  scene: { plan, source },
  beatIndex,
  beatFrame,
}: Readonly<BeatFrame>): string {
  const content = getReleasedContentFromBeat(plan.beats[beatIndex]);
  if (content.kind !== "stock") {
    throw new Error("The study's beats are stock diagrams");
  }
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(ContinuityGraphicObjects, {
        content,
        frame: beatFrame,
      }),
    }),
  );
}

/** Where a beat's camera puts bounds of its diagram on the stage. */
export function toStageBounds({
  scene: { plan, theme, graphicInset },
  beatIndex,
  beatFrame,
  bounds: { left, top, right, bottom },
}: Readonly<BeatFrame & Readonly<{ bounds: Bounds }>>): Bounds {
  const beat = plan.beats[beatIndex];
  const placed = getContinuityTokenAnchor({
    beat: {
      ...beat,
      content: getReleasedContentFromBeat(beat),
      token: {
        label: "measured",
        appearance: "outline",
        followsCamera: true,
        anchor: { x: left, y: top, width: right - left, height: bottom - top },
      },
    },
    beatFrame,
    cameraMotion: plan.cameraMotion,
    graphicInset,
    settings: MotionSettings.makeMotionSettingsThemeFromVideoTheme({ theme }),
  })!;
  return {
    left: placed.x,
    top: placed.y,
    right: placed.x + placed.width,
    bottom: placed.y + placed.height,
  };
}

/** Courier New gives every character this share of the type size. */
const COURIER_ADVANCE = 0.6;

/**
 * A label's bounds at the width a browser draws. The shared helper measures
 * Classic's Courier New with proportional widths, which are too narrow.
 */
function _getInkBounds(text: DrawnStockPaint["texts"][number]): Bounds {
  const { attributes, fontSize, left, right } = text;
  if (!attributes["font-family"]?.includes("Courier New")) {
    return text;
  }
  const missing =
    text.text.length * COURIER_ADVANCE * fontSize - (right - left);
  const anchor = attributes["text-anchor"] ?? "start";
  const before = anchor === "end" ? 1 : anchor === "middle" ? 0.5 : 0;
  return {
    ...text,
    left: left - missing * before,
    right: right + missing * (1 - before),
  };
}

/** A diagram's visible labels and boxes on the stage. */
export function getStagePaint(options: Readonly<BeatFrame>): {
  labels: Array<Bounds & { label: string }>;
  boxes: Bounds[];
} {
  const { texts, rects }: DrawnStockPaint = getDrawnStockPaintFromMarkup(
    drawDiagram(options),
  );
  return {
    labels: texts.map((text) => {
      return {
        // An unnamed label would report the whole diagram's name.
        label: text.text.trim(),
        ...toStageBounds({ ...options, bounds: _getInkBounds(text) }),
      };
    }),
    // The first box is the diagram's own ground.
    boxes: rects.slice(1).map((bounds) => {
      return toStageBounds({ ...options, bounds });
    }),
  };
}

/** The transition's eased progress on a frame of the second beat. */
export function getStudyTransition({
  plan,
  theme,
  graphicInset,
}: Readonly<StudyScene>): {
  props: ReturnType<
    typeof getContinuityBeatTransition
  >["presentation"]["props"];
  getProgress: (beatFrame: number) => number;
} {
  const { timing, presentation } = getContinuityBeatTransition({
    beat: plan.beats[1],
    index: 1,
    plan,
    settings: MotionSettings.makeMotionSettingsThemeFromVideoTheme({ theme }),
    morph: theme.components.Morph,
    aperture: theme.components.Aperture,
    graphicInset,
  });
  return {
    props: presentation.props,
    getProgress: (beatFrame) => {
      return timing.getProgress({ frame: beatFrame, fps: 30 });
    },
  };
}

/** The part of the stage the scene leaves for its diagrams. */
export function getBodyBounds({
  graphicInset: { x, top, bottom },
}: Readonly<StudyScene>): Bounds {
  return { left: x, top, right: 1600 - x, bottom: 840 - bottom };
}

/** Whether bounds lie completely inside others. */
export function isWithin({
  inner,
  outer,
}: Readonly<{ inner: Bounds; outer: Bounds }>): boolean {
  return (
    inner.left >= outer.left &&
    inner.top >= outer.top &&
    inner.right <= outer.right &&
    inner.bottom <= outer.bottom
  );
}
